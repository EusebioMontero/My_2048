// Jugadores: las tablas y lo que comparten el ranking (index.js) y los duelos (arena.js).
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
export const GENERICO = /^jugador\d*$/;               // «Jugador 12» solo lo asigna el servidor

/** Ana, ANA, Ána y A_na son el mismo nombre: así nadie puede imitar a otro. */
export const unico = nombre => nombre.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ _-]/g, '');

export const huella = async clave => {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
};

let tablas;                                     // se crean solas la primera vez que arranca cada copia del Worker
export const prepara = db => tablas ??= db.batch(TABLAS.map(t => db.prepare(t))).catch(e => { tablas = undefined; throw e; });

export const busca = (db, quien) => db.prepare('SELECT id, nombre FROM jugadores WHERE huella = ?').bind(quien).first();
/** El jugador de esa clave. Si no existe, lo crea con un nombre genérico; nada si esa dirección ha creado demasiados. */
export async function asegura(env, quien, ip) {
  const db = env.DB, j = await busca(db, quien);
  if (j) return j;
  if (!(await env.FRENO.limit({ key: ip })).success) return null;
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO jugadores (nombre, nombre_unico, huella) VALUES ('', ?1, ?1)").bind(quien),
    db.prepare("UPDATE jugadores SET nombre = 'Jugador ' || id, nombre_unico = 'jugador' || id WHERE huella = ? AND nombre = ''").bind(quien),
  ]);
  return busca(db, quien);
}
