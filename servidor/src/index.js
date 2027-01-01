// Nombres de usuario del juego. Un solo recurso, /jugador:
//   PUT    {"nombre":"Ana"}  crea el jugador de esa clave o le cambia el nombre
//   DELETE                   lo borra
// No hay correo ni contraseña: cada dispositivo inventa una clave al azar y la envía en «Authorization: Bearer».
// Aquí solo se guarda su huella (SHA-256), de modo que leer la base de datos no permite hacerse pasar por nadie.
const TABLA = `CREATE TABLE IF NOT EXISTS jugadores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  nombre_unico TEXT NOT NULL UNIQUE,
  huella TEXT NOT NULL UNIQUE,
  creado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;
const CORS = {
  'Access-Control-Allow-Origin': '*',          // sin cookies: quien manda es la clave, no el origen
  'Access-Control-Allow-Methods': 'PUT, DELETE',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};
const RESERVADOS = ['admin', 'administrador', 'moderador', 'soporte', 'eusebiomontero'];
const LETRA = 'A-Za-z0-9À-ÖØ-öø-ÿ';
const VALIDO = new RegExp(`^[${LETRA}]([ _-]?[${LETRA}])*$`);

const responde = (estado, datos) => Response.json(datos, { status: estado, headers: CORS });
const error = (estado, codigo) => responde(estado, { error: codigo });

/** Ana, ANA, Ána y A_na son el mismo nombre: así nadie puede imitar a otro. */
export const unico = nombre => nombre.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ _-]/g, '');

export const limpia = nombre => {
  if (typeof nombre !== 'string') return null;
  const n = nombre.normalize('NFC').trim().replace(/ +/g, ' ');
  return n.length <= 15 && unico(n).length >= 3 && VALIDO.test(n) ? n : null;
};

const huella = async clave => {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
};

let tabla;                                      // se crea sola la primera vez que arranca cada copia del Worker
const prepara = db => tabla ??= db.prepare(TABLA).run().catch(e => { tabla = undefined; throw e; });

async function guarda(req, db, quien) {
  const texto = await req.text();
  let nombre = null;
  try { if (texto.length < 1000) nombre = limpia(JSON.parse(texto)?.nombre); } catch { /* no es JSON */ }
  if (!nombre) return error(400, 'nombre');
  const clave = unico(nombre);
  if (RESERVADOS.includes(clave)) return error(409, 'ocupado');
  try {
    const r = await db.prepare('UPDATE jugadores SET nombre = ?, nombre_unico = ? WHERE huella = ?').bind(nombre, clave, quien).run();
    if (!r.meta.changes) await db.prepare('INSERT INTO jugadores (nombre, nombre_unico, huella) VALUES (?, ?, ?)').bind(nombre, clave, quien).run();
  } catch (e) {
    if (/UNIQUE constraint failed: jugadores\.nombre_unico/.test(e.message)) return error(409, 'ocupado');
    throw e;
  }
  return responde(200, { nombre });
}

export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname !== '/jugador') return error(404, 'ruta');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'PUT' && req.method !== 'DELETE') return error(405, 'metodo');
    const clave = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || '')?.[1];
    if (!clave) return error(401, 'clave');
    try {
      const { success } = await env.FRENO.limit({ key: req.headers.get('CF-Connecting-IP') || 'local' });
      if (!success) return error(429, 'espera');
      await prepara(env.DB);
      const quien = await huella(clave);
      if (req.method === 'PUT') return await guarda(req, env.DB, quien);
      await env.DB.prepare('DELETE FROM jugadores WHERE huella = ?').bind(quien).run();
      return responde(200, {});
    } catch (e) {
      console.error(e);
      return error(500, 'servidor');
    }
  },
};
