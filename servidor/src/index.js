import { ofende } from './palabras.js';

// Jugadores y ranking del juego. Recursos:
//   PUT    /jugador  {"nombre":"Ana"}             crea el jugador de esa clave o le cambia el nombre
//   DELETE /jugador                               lo borra, con sus puntuaciones
//   PUT    /puntos   {"marcas":{"a4":1234}}       guarda sus récords; si el jugador no existe, lo crea con un nombre genérico
//   GET    /ranking?tabla=a4                      los mejores de un tablero y, si se envía la clave, el puesto propio
//   POST   /denuncia {"id":7,"nombre":"Ana"}      avisa de un nombre ofensivo
// Hay una tabla de clasificación por modo (a: avanzado, b: básico) y tamaño (3, 4 y 5).
// No hay correo ni contraseña: cada dispositivo inventa una clave al azar y la envía en «Authorization: Bearer».
// Aquí solo se guarda su huella (SHA-256), de modo que leer la base de datos no permite hacerse pasar por nadie.
const TABLAS = [`CREATE TABLE IF NOT EXISTS jugadores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  nombre_unico TEXT NOT NULL UNIQUE,
  huella TEXT NOT NULL UNIQUE,
  creado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`, `CREATE TABLE IF NOT EXISTS puntuaciones (
  jugador INTEGER NOT NULL,
  tabla TEXT NOT NULL,
  puntos INTEGER NOT NULL,
  cuando TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (jugador, tabla)
) WITHOUT ROWID`, 'CREATE INDEX IF NOT EXISTS por_puntos ON puntuaciones (tabla, puntos DESC, cuando)',
`CREATE TABLE IF NOT EXISTS denuncias (
  jugador INTEGER NOT NULL,
  de INTEGER NOT NULL,
  PRIMARY KEY (jugador, de)
) WITHOUT ROWID`];
// Lo máximo que se admite en cada tablero. En el básico la partida acaba en el objetivo, así que es un tope real;
// en el avanzado no hay final y es solo una cifra a la que no se llega jugando. Frena las trampas burdas, no todas:
// el juego corre en el dispositivo del jugador y quien sepa puede enviar una puntuación inventada pero creíble.
const TOPE = { a3: 200_000, a4: 4_000_000, a5: 20_000_000, b3: 8_000, b4: 160_000, b5: 1_200_000 };
const PRIMEROS = 50;                            // jugadores que se muestran
const RETIRA = 3;                               // denuncias de jugadores distintos que cambian un nombre por el genérico
const CORS = {
  'Access-Control-Allow-Origin': '*',          // sin cookies: quien manda es la clave, no el origen
  'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};
const RESERVADOS = ['admin', 'administrador', 'moderador', 'soporte', 'eusebiomontero'];
const GENERICO = /^jugador\d*$/;               // «Jugador 12» solo lo asigna el servidor
const LETRA = 'A-Za-z0-9À-ÖØ-öø-ÿ';
const VALIDO = new RegExp(`^[${LETRA}]([ _-]?[${LETRA}])*$`);

const responde = (estado, datos) => Response.json(datos, { status: estado, headers: CORS });
const error = (estado, codigo) => responde(estado, { error: codigo });

/** Ana, ANA, Ána y A_na son el mismo nombre: así nadie puede imitar a otro. */
export const unico = nombre => nombre.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ _-]/g, '');

export const limpia = nombre => typeof nombre === 'string' ? nombre.normalize('NFC').trim().replace(/ +/g, ' ') : '';
/** Por qué no vale un nombre, o nada si vale. El juego explica cada motivo al jugador. */
export const pega = n => n.length > 15 ? 'largo' : n && !VALIDO.test(n) ? 'signos' : unico(n).length < 3 ? 'corto' : ofende(n) ? 'palabra' : null;

const huella = async clave => {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
};

let tablas;                                     // se crean solas la primera vez que arranca cada copia del Worker
const prepara = db => tablas ??= db.batch(TABLAS.map(t => db.prepare(t))).catch(e => { tablas = undefined; throw e; });

const lee = async req => {
  const texto = await req.text();
  try { return texto.length < 1000 ? JSON.parse(texto) : null; } catch { return null; }
};
const busca = (db, quien) => db.prepare('SELECT id, nombre FROM jugadores WHERE huella = ?').bind(quien).first();

async function guarda(req, db, quien) {
  const nombre = limpia((await lee(req))?.nombre);
  const motivo = pega(nombre);
  if (motivo) return responde(400, { error: 'nombre', motivo });
  const clave = unico(nombre);
  if (RESERVADOS.includes(clave) || GENERICO.test(clave)) return responde(409, { error: 'ocupado', motivo: 'reservado' });
  try {
    // Un nombre distinto empieza sin denuncias.
    await db.prepare('DELETE FROM denuncias WHERE jugador = (SELECT id FROM jugadores WHERE huella = ? AND nombre_unico <> ?)').bind(quien, clave).run();
    const r = await db.prepare('UPDATE jugadores SET nombre = ?, nombre_unico = ? WHERE huella = ?').bind(nombre, clave, quien).run();
    if (!r.meta.changes) await db.prepare('INSERT INTO jugadores (nombre, nombre_unico, huella) VALUES (?, ?, ?)').bind(nombre, clave, quien).run();
  } catch (e) {
    if (/UNIQUE constraint failed: jugadores\.nombre_unico/.test(e.message)) return error(409, 'ocupado');
    throw e;
  }
  return responde(200, { nombre });
}

async function puntua(req, env, quien, ip) {
  const db = env.DB, marcas = (await lee(req))?.marcas;
  if (!marcas || typeof marcas !== 'object') return error(400, 'marcas');
  // Cada unión suma un múltiplo de 4. Lo que no es creíble se descarta sin rechazar el resto.
  const buenas = Object.entries(marcas).filter(([t, p]) => Object.hasOwn(TOPE, t) && Number.isInteger(p) && p > 0 && p % 4 === 0 && p <= TOPE[t]);
  let j = await busca(db, quien);
  if (!j && buenas.length) {
    if (!(await env.FRENO.limit({ key: ip })).success) return error(429, 'espera');
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO jugadores (nombre, nombre_unico, huella) VALUES ('', ?1, ?1)").bind(quien),
      db.prepare("UPDATE jugadores SET nombre = 'Jugador ' || id, nombre_unico = 'jugador' || id WHERE huella = ? AND nombre = ''").bind(quien),
    ]);
    j = await busca(db, quien);
  }
  if (buenas.length) await db.batch(buenas.map(([t, p]) => db.prepare(`INSERT INTO puntuaciones (jugador, tabla, puntos) VALUES (?, ?, ?)
    ON CONFLICT (jugador, tabla) DO UPDATE SET puntos = excluded.puntos, cuando = CURRENT_TIMESTAMP WHERE excluded.puntos > puntos`).bind(j.id, t, p)));
  return responde(200, { nombre: j?.nombre ?? null });
}

async function clasifica(url, db, quien) {
  const tabla = url.searchParams.get('tabla');
  if (!Object.hasOwn(TOPE, tabla)) return error(400, 'tabla');
  const [lista, cuenta, mio] = await db.batch([
    db.prepare(`SELECT j.id, j.nombre, p.puntos FROM puntuaciones p JOIN jugadores j ON j.id = p.jugador
      WHERE p.tabla = ? ORDER BY p.puntos DESC, p.cuando LIMIT ${PRIMEROS}`).bind(tabla),
    db.prepare('SELECT COUNT(*) AS total FROM puntuaciones WHERE tabla = ?').bind(tabla),
    db.prepare(`SELECT j.id, j.nombre, p.puntos, 1 + (SELECT COUNT(*) FROM puntuaciones o WHERE o.tabla = p.tabla AND o.puntos > p.puntos) AS puesto
      FROM jugadores j JOIN puntuaciones p ON p.jugador = j.id WHERE j.huella = ? AND p.tabla = ?`).bind(quien ?? '', tabla),
  ]);
  const primeros = [];                          // con los mismos puntos se comparte el puesto
  for (const [i, f] of lista.results.entries()) primeros.push({ ...f, puesto: f.puntos === primeros[i - 1]?.puntos ? primeros[i - 1].puesto : i + 1, generico: GENERICO.test(unico(f.nombre)) });
  return responde(200, { total: cuenta.results[0].total, primeros, yo: mio.results[0] ?? null });
}

async function denuncia(req, db, quien) {
  const d = await lee(req), de = await busca(db, quien);
  if (!de) return error(403, 'jugador');        // solo denuncia quien también está en el ranking
  const otro = Number.isInteger(d?.id) ? await db.prepare('SELECT id, nombre FROM jugadores WHERE id = ?').bind(d.id).first() : null;
  // Si ya ha cambiado de nombre, o es el genérico, no hay nada que denunciar.
  if (!otro || otro.id === de.id || otro.nombre !== d.nombre || GENERICO.test(unico(otro.nombre))) return responde(200, {});
  await db.prepare('INSERT OR IGNORE INTO denuncias (jugador, de) VALUES (?, ?)').bind(otro.id, de.id).run();
  const { veces } = await db.prepare('SELECT COUNT(*) AS veces FROM denuncias WHERE jugador = ?').bind(otro.id).first();
  if (veces >= RETIRA) await db.batch([
    db.prepare("UPDATE jugadores SET nombre = 'Jugador ' || id, nombre_unico = 'jugador' || id WHERE id = ?").bind(otro.id),
    db.prepare('DELETE FROM denuncias WHERE jugador = ?').bind(otro.id),
  ]);
  return responde(200, {});
}

const borra = (db, quien) => db.batch([
  db.prepare('DELETE FROM denuncias WHERE jugador = (SELECT id FROM jugadores WHERE huella = ?1) OR de = (SELECT id FROM jugadores WHERE huella = ?1)').bind(quien),
  db.prepare('DELETE FROM puntuaciones WHERE jugador = (SELECT id FROM jugadores WHERE huella = ?)').bind(quien),
  db.prepare('DELETE FROM jugadores WHERE huella = ?').bind(quien),
]);

const RUTAS = { '/jugador': ['PUT', 'DELETE'], '/puntos': ['PUT'], '/ranking': ['GET'], '/denuncia': ['POST'] };

export default {
  async fetch(req, env) {
    const url = new URL(req.url), ruta = url.pathname;
    if (!Object.hasOwn(RUTAS, ruta)) return error(404, 'ruta');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!RUTAS[ruta].includes(req.method)) return error(405, 'metodo');
    const clave = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || '')?.[1];
    if (!clave && ruta !== '/ranking') return error(401, 'clave');
    try {
      const ip = req.headers.get('CF-Connecting-IP') || 'local';
      // Ver el ranking y enviar récords es frecuente; registrar nombres y denunciar, no.
      const { success } = await (ruta === '/ranking' || ruta === '/puntos' ? env.FRENO_RANKING : env.FRENO).limit({ key: ip });
      if (!success) return error(429, 'espera');
      await prepara(env.DB);
      const quien = clave && await huella(clave);
      if (ruta === '/ranking') return await clasifica(url, env.DB, quien);
      if (ruta === '/puntos') return await puntua(req, env, quien, ip);
      if (ruta === '/denuncia') return await denuncia(req, env.DB, quien);
      if (req.method === 'PUT') return await guarda(req, env.DB, quien);
      await borra(env.DB, quien);
      return responde(200, {});
    } catch (e) {
      console.error(e);
      return error(500, 'servidor');
    }
  },
};
