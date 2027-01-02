// Arranca el entorno de pruebas en local y juega duelos por la conexión, como haría el juego. Lo lanza npm run prueba.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unstable_startWorker } from 'wrangler';
import '../reglas.js';

const { desliza, nace, atascado, sorteo, salida } = globalThis.REGLAS, cero = () => 0;
const datos = mkdtempSync(join(tmpdir(), 'juego-2048-'));
const w = await unstable_startWorker({ config: 'wrangler.toml', env: 'pruebas', dev: { persist: datos, server: { port: 0 }, inspector: false, watch: false } });
const url = new URL('/arena', await w.url); url.protocol = 'ws:';

const abiertas = [];
/** Un jugador conectado. `llega` espera el siguiente mensaje de un tipo que cumpla una condición. */
const entra = async (nombre, clave = randomBytes(32).toString('hex'), duelo) => {
  const ws = new WebSocket(url), cola = [], esperas = [];
  abiertas.push(ws);
  ws.onmessage = e => { const m = JSON.parse(e.data), i = esperas.findIndex(x => x.vale(m)); if (i >= 0) esperas.splice(i, 1)[0].da(m); else cola.push(m); };
  const cerrada = new Promise(r => ws.onclose = e => r(e.code));
  await new Promise((r, mal) => { ws.onopen = r; ws.onerror = mal; });
  const envia = (tipo, m) => ws.send(JSON.stringify({ tipo, ...m }));
  const llega = (tipo, cond = () => true, ms = 9000) => new Promise((da, mal) => {
    const vale = m => m.tipo === tipo && cond(m), i = cola.findIndex(vale);
    if (i >= 0) return da(cola.splice(i, 1)[0]);
    const x = { vale, da: m => { clearTimeout(reloj); da(m); } }, reloj = setTimeout(() => { esperas.splice(esperas.indexOf(x), 1); mal(new Error(`${nombre} no recibe «${tipo}». Tiene: ${JSON.stringify(cola).slice(0, 600)}`)); }, ms);
    esperas.push(x);
  });
  envia('hola', { clave, duelo });
  const { id } = await llega('yo');
  return { ws, clave, id, envia, llega, cerrada, cola };
};
/** Juega en local `cuantas` jugadas desde la salida, como el juego. */
const juega = (n, semilla, cuantas, orden = [3, 0, 2, 1]) => {
  const st = { t: salida(n, semilla, cero), x: 0 }; let s = 0, d = '', combos = 0;
  for (let k = 1; k <= cuantas && !atascado(n, st); k++) for (const c of orden) {
    const r = desliza(n, st, c, cero); if (!r.moved) continue;
    const u = r.out.filter(t => t.k); if (u.length > 1 || u.some(t => t.k > 1)) combos++;
    st.t = r.out; s += r.gain; d += c; nace(n, st, cero, sorteo(semilla, k)); break;
  }
  return { st, s, d, combos };
};
const esta = id => m => m.lista.some(f => f.id === id), noesta = id => m => !esta(id)(m);
/** Ana espera, Luis la reta y Ana acepta. */
const reto = async (ana, luis, n, min) => {
  ana.envia('espera', { n, min });
  await luis.llega('lista', m => m.lista.some(f => f.id === ana.id && f.n === n && f.min === min));
  luis.envia('reta', { id: ana.id, n, min });
  assert.deepEqual(await ana.llega('reto').then(({ n, min }) => [n, min]), [n, min]);
};

try {
  let ana = await entra('Ana'); const luis = await entra('Luis'), eva = await entra('Eva');
  // La lista
  ana.envia('espera', { n: 7, min: 2 }); ana.envia('espera', { n: 3, min: 3 });
  await reto(ana, luis, 3, 2);
  await eva.llega('lista', esta(ana.id)); await eva.llega('lista', noesta(ana.id));
  eva.envia('reta', { id: ana.id, n: 3, min: 2 }); assert.equal((await eva.llega('rechazado')).motivo, 'ido', 'solo un reto a la vez');
  ana.envia('rechaza'); assert.equal((await luis.llega('rechazado')).motivo, 'no');
  await luis.llega('lista', esta(ana.id));
  luis.envia('reta', { id: ana.id, n: 3, min: 2 }); assert.equal((await luis.llega('rechazado')).motivo, 'no', 'no se insiste a quien ha dicho que no');
  eva.envia('reta', { id: ana.id, n: 3, min: 4 }); assert.equal((await eva.llega('rechazado')).motivo, 'ido', 'el reto es el que se vio en la lista');
  eva.envia('reta', { id: ana.id, n: 3, min: 2 }); await ana.llega('reto'); eva.envia('cancela'); await ana.llega('retofuera');
  eva.envia('reta', { id: ana.id, n: 3, min: 2 }); await ana.llega('reto'); ana.envia('rechaza', { solo: true });
  assert.equal((await eva.llega('rechazado')).motivo, 'ausente');
  assert.ok(noesta(ana.id)((ana.cola.length = 0, await ana.llega('lista', noesta(ana.id)))), 'quien no contesta sale de la lista');

  // Una partida completa a tiempo (6 segundos)
  for (const x of [ana, luis, eva]) x.cola.length = 0;
  await reto(ana, luis, 4, .1); ana.envia('acepta');
  const da = await ana.llega('duelo'), dl = await luis.llega('duelo');
  assert.equal(da.semilla, dl.semilla); assert.deepEqual(da.yo.t, dl.yo.t, 'los dos empiezan igual'); assert.ok(da.queda > 8000 && da.queda <= 9500);
  const pa = juega(4, da.semilla, 60), pl = juega(4, da.semilla, 20);
  ana.envia('j', { i: 0, d: pa.d.slice(0, 30) }); ana.envia('j', { i: 40, d: pa.d.slice(40) });
  assert.equal((await ana.llega('desde')).k, 30, 'si falta una parte, la pide');
  ana.envia('j', { i: 20, d: pa.d.slice(20) });                       // lo repetido no cuenta dos veces
  assert.equal((await luis.llega('rival', m => m.s === pa.s)).s, pa.s, 'la sala cuenta los mismos puntos que el juego');
  assert.ok(pa.combos > 0);
  luis.envia('j', { i: 0, d: pl.d }); const visto = await ana.llega('rival', m => m.s === pl.s); assert.ok(!pl.combos || visto.v, 'avisa de los combos del rival');
  // Ana pierde la conexión, vuelve y sigue donde estaba
  ana.ws.close(); await luis.llega('rival', m => m.red === false);
  ana = await entra('Ana', ana.clave);
  const otra = await ana.llega('duelo'); assert.equal(otra.yo.k, pa.d.length); assert.equal(otra.yo.s, pa.s); assert.equal(otra.id, da.id);
  await luis.llega('rival', m => m.red === true);
  const sinSalida = [0, 1, 2, 3].find(c => !desliza(4, pa.st, c, cero).moved);
  if (sinSalida !== undefined) { ana.envia('j', { i: pa.d.length, d: String(sinSalida) }); assert.ok((await ana.llega('duelo')).corrige, 'una jugada imposible se corrige'); }
  const fa = await ana.llega('final', undefined, 12000), fl = await luis.llega('final');
  assert.deepEqual([fa.motivo, fa.gana, fa.yo, fa.rival], ['tiempo', 1, pa.s, pl.s]); assert.deepEqual([fl.gana, fl.yo, fl.rival], [-1, pl.s, pa.s]);

  // Los dos sin jugadas: acaba antes. Mismas jugadas: empate.
  await reto(ana, luis, 3, 8); ana.envia('acepta');
  const { semilla } = await ana.llega('duelo'); await luis.llega('duelo');
  const fin = juega(3, semilla, 9999); ana.envia('j', { i: 0, d: fin.d }); await luis.llega('rival', m => m.parado);
  luis.envia('j', { i: 0, d: fin.d });
  assert.deepEqual(await luis.llega('final').then(f => [f.motivo, f.gana, f.yo]), ['parados', 0, fin.s]); await ana.llega('final');

  // Abandono, y el resultado espera a quien estaba sin conexión
  await reto(ana, luis, 5, 4); ana.envia('acepta');
  const { id: duelo } = await luis.llega('duelo'); await ana.llega('duelo');
  luis.ws.close(); await ana.llega('rival', m => m.red === false); ana.envia('abandona');
  assert.deepEqual(await ana.llega('final').then(f => [f.motivo, f.gana]), ['abandono', -1]);
  const vuelve = await entra('Luis', luis.clave, duelo); assert.equal((await vuelve.llega('final')).gana, 1);
  const perdido = await entra('Nadie', undefined, 'x'); await perdido.llega('sinduelo');

  // Una sola conexión por jugador, y mensajes sin sentido
  await entra('Eva', eva.clave); assert.equal(await eva.cerrada, 4001);
  perdido.envia('constructor'); perdido.envia('j', { i: 0, d: '0' }); perdido.envia('acepta'); await perdido.llega('retofuera');
  perdido.ws.send('{'); assert.equal(await perdido.cerrada, 1008);

  // El robot: acepta retos con el tablero y el tiempo pedidos, y en pruebas reta a quien espera
  vuelve.envia('reta', { id: 0, n: 4, min: 99 }); vuelve.envia('reta', { id: 0, n: 3, min: 4 });
  assert.deepEqual(await vuelve.llega('duelo').then(d => [d.n, d.min, d.rival.nombre]), [3, 4, 'Robot']); await vuelve.llega('rival', m => m.s > 0); vuelve.envia('abandona'); await vuelve.llega('final');
  vuelve.envia('espera', { n: 5, min: 2 }); assert.equal((await vuelve.llega('reto')).nombre, 'Robot'); vuelve.envia('acepta'); assert.equal((await vuelve.llega('duelo')).n, 5);
  console.log('Duelos: todo correcto');
} finally { for (const ws of abiertas) ws.close(); await w.dispose(); rmSync(datos, { recursive: true, force: true }); }
