import { DurableObject } from 'cloudflare:workers';
import '../../reglas.js';
import { asegura, GENERICO, huella, prepara, unico } from './jugadores.js';
import { elige, piensa } from './robot.js';

// Duelos: la lista de quienes esperan rival, los retos y las partidas en curso. Todo pasa por una única sala.
// Cada jugador mantiene una conexión (WebSocket) y se hablan con mensajes JSON {tipo, ...}:
//   juego → sala   hola {clave, duelo}   espera {n, min}   noespera   reta {id, n, min}   cancela
//                  acepta   rechaza {solo}   j {i, d}   abandona
//   sala → juego   yo   lista   reto   retofuera   rechazado   duelo   sinduelo   rival   desde   final   error
// Quién manda en los puntos es la sala: el juego envía solo las direcciones (j: desde la jugada i, la cadena d de cifras
// 0 a 3) y aquí se repite la partida con las mismas reglas y la misma semilla. Un corte de conexión no pierde nada: si falta
// alguna jugada, la sala pide las que no tiene con «desde».
// Lo que dura mientras se espera va pegado a la conexión; los duelos, en la base de datos de la sala, y se borran al acabar.
const { desliza, nace, atascado, sorteo, salida } = globalThis.REGLAS;
const CUENTA = 3500;                            // cuenta atrás antes de empezar
const GRACIA = 1500;                            // margen para que lleguen las últimas jugadas
const RECUERDO = 120_000;                       // lo que se guarda un resultado, por si alguien estaba sin conexión
const CALLADO = 100_000;                        // sin señales de vida este tiempo, deja de salir en la lista
const MAXIMO = 1000;                            // conexiones a la vez
const ROBOT = { id: 0, nombre: 'Robot' };       // siempre está en la lista y juega con el tablero y el tiempo que se le pidan
const cero = () => 0;

export class Arena extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));   // no despierta a la sala
    this.duelos = new Map();
    this.relojes = new Map();                   // duelos con cambios sin guardar
    ctx.blockConcurrencyWhile(async () => { for (const d of (await ctx.storage.list({ prefix: 'd:' })).values()) {
      this.duelos.set(d.id, d);
      if (!d.acabado && d.j.some(j => j.id === ROBOT.id)) this.mueveRobot(d, piensa());   // sigue donde estaba si la sala se reinicia
    } });
  }

  fetch(req) {
    if (this.ctx.getWebSockets().length >= MAXIMO) return new Response(null, { status: 503 });
    const [juego, sala] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(sala);
    sala.serializeAttachment({ ip: req.headers.get('CF-Connecting-IP') || 'local', desde: Date.now() });
    return new Response(null, { status: 101, webSocket: juego });
  }

  async webSocketMessage(ws, texto) {
    let m;
    try { m = typeof texto === 'string' && texto.length < 20_000 ? JSON.parse(texto) : null; } catch { /* se trata abajo */ }
    if (!m || typeof m !== 'object') return ws.close(1008, 'mensaje');
    const yo = this.lee(ws);
    if (m.tipo === 'hola') return this.hola(ws, m);
    if (yo.id === undefined || !Object.hasOwn(ACCIONES, m.tipo)) return;
    await ACCIONES[m.tipo].call(this, ws, yo, m);
  }

  webSocketClose(ws) { this.sale(ws); }
  webSocketError(ws) { this.sale(ws); }

  /* ---------- Conexiones ---------- */
  lee(ws) { return ws.deserializeAttachment() ?? {}; }
  pon(ws, cambios) { ws.serializeAttachment({ ...this.lee(ws), ...cambios }); }
  envia(ws, datos) { try { ws?.send(JSON.stringify(datos)); } catch { /* se está cerrando */ } }
  conectados() { return this.ctx.getWebSockets().filter(w => w.readyState === 1 && this.lee(w).id !== undefined); }
  de(id) { return this.conectados().find(w => this.lee(w).id === id); }

  async hola(ws, m) {
    if (!/^[0-9a-f]{64}$/.test(m.clave)) return ws.close(1008, 'clave');
    await prepara(this.env.DB);
    const j = await asegura(this.env, await huella(m.clave), this.lee(ws).ip);
    if (!j) { this.envia(ws, { tipo: 'error', error: 'espera' }); return ws.close(1013, 'espera'); }
    const otra = this.de(j.id);                 // una sola conexión por jugador: manda la última
    if (otra && otra !== ws) { this.sale(otra); otra.close(4001, 'otra'); }
    this.pon(ws, { id: j.id, nombre: j.nombre });
    this.envia(ws, { tipo: 'yo', id: j.id, nombre: j.nombre });
    const d = this.suyo(j.id, m.duelo);
    if (d) {
      if (d.acabado) this.final(d, j.id);
      else { this.pon(ws, { duelo: d.id }); this.enviaDuelo(d, j.id); this.envia(this.de(this.rival(d, j.id).id), { tipo: 'rival', red: true }); }
    } else if (m.duelo) this.envia(ws, { tipo: 'sinduelo' });
    this.envia(ws, this.lista());
  }

  sale(ws) {
    const yo = this.lee(ws);
    if (yo.id === undefined) return;
    this.pon(ws, { id: undefined });            // desde aquí ya no cuenta como conectado
    this.sueltaReto(yo, 'ido');
    const d = this.duelos.get(yo.duelo);
    if (d && !d.acabado) { this.guarda(d); this.envia(this.de(this.rival(d, yo.id).id), { tipo: 'rival', red: false }); }
    if (yo.espera || yo.reta !== undefined) this.publica();
  }

  /* ---------- Lista y retos ---------- */
  vale(n, min) { return [3, 4, 5].includes(n) && (this.env.PRUEBAS ? [.1, .5, 2, 4, 8] : [2, 4, 8]).includes(min); }
  libre(yo) { return yo.duelo === undefined && yo.reta === undefined && yo.de === undefined; }
  lista() {
    const ya = Date.now(), lista = [];
    for (const w of this.conectados()) {
      const { id, nombre, espera, desde, ...yo } = this.lee(w);
      if (!espera || !this.libre(yo) || ya - Math.max(desde, this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0) > CALLADO) continue;
      lista.push({ id, nombre, ...espera, generico: GENERICO.test(unico(nombre)) });
    }
    return { tipo: 'lista', lista: [...lista.slice(0, 50), { ...ROBOT, robot: true, generico: true }] };
  }
  publica() { const l = this.lista(); for (const w of this.conectados()) if (this.lee(w).duelo === undefined) this.envia(w, l); }

  /** Deshace el reto pendiente de quien se va o lo anula, sea el que reta o el retado, y avisa al otro. */
  sueltaReto(yo, motivo) {
    if (yo.reta) { const w = this.de(yo.reta); if (w) { this.pon(w, { de: undefined }); this.envia(w, { tipo: 'retofuera' }); } }
    if (yo.de) { const w = this.de(yo.de); if (w) { this.pon(w, { reta: undefined }); this.envia(w, { tipo: 'rechazado', motivo }); } }
  }

  /* ---------- Duelos ---------- */
  suyo(id, duelo) { return [...this.duelos.values()].find(d => d.j.some(j => j.id === id) && (!d.acabado || d.id === duelo)); }
  rival(d, id) { return d.j.find(j => j.id !== id); }

  async empieza(a, b, n, min) {
    const semilla = crypto.getRandomValues(new Int32Array(1))[0];
    const d = { id: crypto.randomUUID(), n, min, semilla, fin: Date.now() + CUENTA + min * 60_000,
      j: [a, b].map(({ id, nombre }) => ({ id, nombre, t: salida(n, semilla, cero), s: 0, k: 0 })) };
    this.duelos.set(d.id, d);
    for (const { id } of d.j) {
      const w = this.de(id);
      if (w) this.pon(w, { duelo: d.id, espera: undefined, reta: undefined, de: undefined });
      this.enviaDuelo(d, id);
    }
    this.publica();
    await this.ctx.storage.put('d:' + d.id, d);
    await this.alarma();
    if (a.id === ROBOT.id || b.id === ROBOT.id) this.mueveRobot(d, CUENTA + 500);
  }

  enviaDuelo(d, id, corrige) {
    const yo = d.j.find(j => j.id === id), r = this.rival(d, id);
    this.envia(this.de(id), { tipo: 'duelo', id: d.id, n: d.n, min: d.min, semilla: d.semilla, queda: d.fin - Date.now(), corrige,
      yo: { t: yo.t.map(({ v, p, k }) => ({ v, p, k })), s: yo.s, k: yo.k },
      rival: { nombre: r.nombre, s: r.s, parado: !!r.parado, red: r.id === ROBOT.id || !!this.de(r.id) } });
  }

  /** Repite en la sala las jugadas de un jugador y se las cuenta al rival. Devuelve si todas eran posibles. */
  async aplica(d, yo, dirs) {
    let u = 0, k = 0, v = 0, bien = true;       // el mayor combo, la mayor cadena y su azulejo
    for (const c of dirs) {
      const r = desliza(d.n, { t: yo.t, x: 0 }, +c, cero);
      if (!r.moved) { bien = false; break; }
      const uniones = r.out.filter(t => t.k), cadena = Math.max(0, ...uniones.map(t => t.k));
      if ((uniones.length > 1 || cadena > 1) && uniones.length + cadena >= u + k) { u = uniones.length; k = cadena; v = Math.max(...uniones.map(t => t.v)); }
      yo.t = r.out; yo.s += r.gain; yo.k++;
      nace(d.n, { t: yo.t, x: 0 }, cero, sorteo(d.semilla, yo.k));
    }
    yo.parado = atascado(d.n, { t: yo.t, x: 0 });
    this.envia(this.de(this.rival(d, yo.id).id), { tipo: 'rival', s: yo.s, parado: yo.parado, ...(v && { u, k, v }) });
    if (d.j.every(j => j.parado)) await this.termina(d, 'parados');
    else this.guardaLuego(d);
    return bien;
  }

  async termina(d, motivo, pierde) {
    d.acabado = Date.now(); d.motivo = motivo;
    const [a, b] = d.j;
    d.gana = pierde !== undefined ? this.rival(d, pierde).id : a.s === b.s ? null : a.s > b.s ? a.id : b.id;
    for (const { id } of d.j) { this.final(d, id); const w = this.de(id); if (w) this.pon(w, { duelo: undefined }); }
    await this.guarda(d);
    await this.alarma();
    this.publica();
  }
  final(d, id) {
    const yo = d.j.find(j => j.id === id), r = this.rival(d, id);
    this.envia(this.de(id), { tipo: 'final', motivo: d.motivo, gana: d.gana === null ? 0 : d.gana === id ? 1 : -1, yo: yo.s, rival: r.s, nombre: r.nombre });
  }

  // Cada jugada cambia el duelo, pero se guarda como mucho cada 3 segundos: si se perdiera algo, el juego lo vuelve a enviar.
  guardaLuego(d) { if (!this.relojes.has(d.id)) this.relojes.set(d.id, setTimeout(() => this.guarda(d), 3000)); }
  async guarda(d) {
    clearTimeout(this.relojes.get(d.id)); this.relojes.delete(d.id);
    if (this.duelos.has(d.id)) await this.ctx.storage.put('d:' + d.id, d);
  }

  vence(d) { return d.acabado ? d.acabado + RECUERDO : d.fin + GRACIA; }
  async alarma() {
    const cuando = Math.min(...[...this.duelos.values()].map(d => this.vence(d)));
    if (cuando < Infinity) await this.ctx.storage.setAlarm(cuando);
  }
  async alarm() {
    for (const d of [...this.duelos.values()]) {
      if (Date.now() < this.vence(d)) continue;
      if (d.acabado) { this.duelos.delete(d.id); await this.ctx.storage.delete('d:' + d.id); }
      else await this.termina(d, 'tiempo');
    }
    await this.alarma();
  }

  /* ---------- El robot ---------- */
  mueveRobot(d, en) {
    setTimeout(async () => {
      const yo = d.j.find(j => j.id === ROBOT.id);
      if (d.acabado || yo.parado || Date.now() > d.fin) return;
      await this.aplica(d, yo, [elige(d.n, yo.t)]);
      this.mueveRobot(d, piensa());
    }, en);
  }
  robotReta(ws, n, min) {                       // solo en el entorno de pruebas: reta a quien lleve unos segundos esperando sin que nadie lo haga
    setTimeout(() => {
      const yo = this.lee(ws);
      if (ws.readyState !== 1 || yo.id === undefined || yo.espera?.n !== n || yo.espera.min !== min || !this.libre(yo)) return;
      this.pon(ws, { de: ROBOT.id });
      this.envia(ws, { tipo: 'reto', nombre: ROBOT.nombre, n, min });
      this.publica();
    }, 5000);
  }
}

const ACCIONES = {
  espera(ws, yo, { n, min }) {
    if (!this.vale(n, min) || !this.libre(yo)) return;
    this.pon(ws, { espera: { n, min }, no: [] });
    this.publica();
    if (this.env.PRUEBAS) this.robotReta(ws, n, min);
  },
  noespera(ws, yo) {
    this.sueltaReto({ de: yo.de }, 'ido');
    this.pon(ws, { espera: undefined, de: undefined });
    this.publica();
  },
  async reta(ws, yo, { id, n, min }) {
    if (!this.libre(yo) || id === yo.id) return;
    if (id === ROBOT.id) return this.vale(n, min) ? this.empieza(ROBOT, yo, n, min) : undefined;
    const w = this.de(id), otro = w && this.lee(w);
    if (!otro?.espera || !this.libre(otro) || otro.espera.n !== n || otro.espera.min !== min) { this.envia(ws, { tipo: 'rechazado', motivo: 'ido' }); return this.envia(ws, this.lista()); }
    if (otro.no?.includes(yo.id)) return this.envia(ws, { tipo: 'rechazado', motivo: 'no' });   // un «no» vale hasta que vuelva a apuntarse
    this.pon(ws, { reta: id });
    this.pon(w, { de: yo.id });
    this.envia(w, { tipo: 'reto', nombre: yo.nombre, n, min });
    this.publica();
  },
  cancela(ws, yo) {
    if (yo.reta === undefined) return;
    this.sueltaReto({ reta: yo.reta });
    this.pon(ws, { reta: undefined });
    this.publica();
  },
  rechaza(ws, yo, { solo }) {
    if (yo.de === undefined) return;
    this.sueltaReto({ de: yo.de }, solo ? 'ausente' : 'no');
    // Si nadie ha respondido, el jugador no está delante: sale de la lista.
    this.pon(ws, { de: undefined, no: [...(yo.no ?? []), yo.de].slice(-50), ...(solo && { espera: undefined }) });
    this.publica();
  },
  async acepta(ws, yo) {
    if (yo.de === undefined || !yo.espera) return this.envia(ws, { tipo: 'retofuera' });
    const w = this.de(yo.de);
    const otro = yo.de === ROBOT.id ? ROBOT : w && this.lee(w);
    if (!otro) return this.envia(ws, { tipo: 'retofuera' });
    await this.empieza(otro, yo, yo.espera.n, yo.espera.min);
  },
  async j(ws, yo, { i, d: dirs }) {
    const d = this.duelos.get(yo.duelo), mio = d?.j.find(j => j.id === yo.id);
    if (!mio || d.acabado || Date.now() > d.fin + GRACIA || !Number.isInteger(i) || i < 0 || typeof dirs !== 'string' || !/^[0-3]+$/.test(dirs)) return;
    if (i > mio.k) return this.envia(ws, { tipo: 'desde', k: mio.k });
    const nuevas = dirs.slice(mio.k - i);       // las repetidas se saltan
    if (nuevas && !await this.aplica(d, mio, nuevas)) this.enviaDuelo(d, yo.id, true);
  },
  async abandona(ws, yo) {
    const d = this.duelos.get(yo.duelo);
    if (d && !d.acabado) await this.termina(d, 'abandono', yo.id);
  },
};
