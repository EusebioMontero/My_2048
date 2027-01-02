// Arranca el servidor en local, con una base de datos vacía, y comprueba sus respuestas. Uso: npm run prueba
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unstable_startWorker } from 'wrangler';

const datos = mkdtempSync(join(tmpdir(), 'juego-2048-'));
const w = await unstable_startWorker({ config: 'wrangler.toml', dev: { persist: datos, server: { port: 0 }, inspector: false, watch: false } });
let ip = 0;                                     // cada petición llega de una dirección distinta, salvo que se diga otra
const pide = async (method, clave, cuerpo, de = `10.0.0.${++ip}`, ruta = '/jugador') => {
  const r = await w.fetch('http://x' + ruta, { method, headers: { 'CF-Connecting-IP': de, ...(clave && { Authorization: `Bearer ${clave}` }) }, body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });
  return [r.status, await r.json().catch(() => null)];
};
const clave = () => randomBytes(32).toString('hex');
try {
  const ana = clave(), luis = clave();
  assert.deepEqual(await pide('PUT', ana, { nombre: '  Ana   Peña ' }), [200, { nombre: 'Ana Peña' }]);
  assert.deepEqual(await pide('PUT', ana, { nombre: 'Ana Peña' }), [200, { nombre: 'Ana Peña' }], 'repetir el envío no falla');
  for (const igual of ['ana peña', 'ANA_PENA', 'AnaPeña', 'Án-a Pena']) assert.deepEqual(await pide('PUT', luis, { nombre: igual }), [409, { error: 'ocupado' }], igual);
  assert.equal((await pide('PUT', luis, { nombre: 'Luis' }))[0], 200);
  assert.equal((await pide('PUT', luis, { nombre: 'Ana Peña' }))[0], 409, 'no se puede cambiar a uno ocupado');
  assert.equal((await pide('PUT', ana, { nombre: 'Anita' }))[0], 200);
  assert.equal((await pide('PUT', luis, { nombre: 'Ana Peña' }))[0], 200, 'el nombre anterior queda libre');
  for (const [malo, motivo] of [['ab', 'corto'], ['a'.repeat(16), 'largo'], ['<b>hola', 'signos'], ['a__b', 'signos'], ['-abc', 'signos'], ['аdmin', 'signos'], ['', 'corto'], [null, 'corto'], [7, 'corto']]) assert.deepEqual(await pide('PUT', ana, { nombre: malo }), [400, { error: 'nombre', motivo }], String(malo));
  assert.equal((await pide('PUT', ana, 'no es json'))[0], 400);
  assert.equal((await pide('PUT', ana, { nombre: 'Admin' }))[0], 409);
  assert.equal((await pide('PUT', ana, { nombre: 'Robot' }))[0], 409, 'nadie se hace pasar por el robot');
  assert.equal((await pide('PUT', null, { nombre: 'Marta' }))[0], 401);
  assert.equal((await pide('PUT', 'corta', { nombre: 'Marta' }))[0], 401);
  assert.equal((await pide('GET', ana))[0], 405);
  assert.equal((await pide('DELETE', ana))[0], 200);
  assert.equal((await pide('DELETE', ana))[0], 200, 'borrar dos veces no falla');
  assert.equal((await pide('PUT', clave(), { nombre: 'Anita' }))[0], 200, 'un nombre borrado queda libre');
  const dos = await Promise.all([clave(), clave()].map(c => pide('PUT', c, { nombre: 'Carrera' })));
  assert.deepEqual(dos.map(r => r[0]).sort(), [200, 409], 'dos a la vez: solo uno se lo queda');
  const seguidas = []; for (let i = 0; i < 12; i++) seguidas.push((await pide('DELETE', ana, undefined, '10.9.9.9'))[0]);
  assert.ok(seguidas.includes(429), 'el freno actúa');

  // Nombres ofensivos y reservados
  for (const malo of ['Puta', 'p_u_t_a', 'El Puto Amo', 'H1tler', 'Coño', 'Hijoputa99', 'puta 69', 'Gilipollas', '1d10ta', 'gi1ipollas', 'puuuta', 'Imbécil']) assert.deepEqual(await pide('PUT', ana, { nombre: malo }), [400, { error: 'nombre', motivo: 'palabra' }], malo);
  for (const bueno of ['Computadora', 'Penélope', 'Ignazio', 'Cono', 'Tontxu', 'Lola Montes', 'Paco 1984', 'Diputado 5', 'Ana 1999']) assert.equal((await pide('PUT', ana, { nombre: bueno }))[0], 200, bueno);
  assert.equal((await pide('PUT', ana, { nombre: 'Jugador 7' }))[0], 409, 'los nombres genéricos no se eligen');

  // Ranking
  const puntua = (c, marcas) => pide('PUT', c, { marcas }, undefined, '/puntos'), mira = async (t, c) => (await pide('GET', c, undefined, undefined, '/ranking?tabla=' + t))[1];
  assert.deepEqual(await mira('a4'), { total: 0, primeros: [], yo: null });
  const eva = clave(), [e1, { nombre: generico }] = await puntua(eva, { a4: 400, b3: 80 });
  assert.equal(e1, 200); assert.match(generico, /^Jugador \d+$/, 'quien no elige nombre recibe uno genérico');
  assert.deepEqual(await puntua(ana, { a4: 800 }), [200, { nombre: 'Ana 1999' }], 'quien ya tiene nombre lo conserva');
  await puntua(luis, { a4: 400 });
  let t = await mira('a4', eva);
  assert.equal(t.total, 3); assert.deepEqual(t.primeros.map(f => [f.puesto, f.puntos]), [[1, 800], [2, 400], [2, 400]]);
  assert.equal(t.yo.puesto, 2); assert.equal(t.yo.nombre, generico);
  assert.equal(JSON.stringify(t).includes('huella'), false);
  assert.equal((await mira('b3')).total, 1); assert.equal((await mira('a4')).yo, null);
  await puntua(eva, { a4: 200 }); assert.equal((await mira('a4', eva)).yo.puntos, 400, 'una marca peor no baja el récord');
  await puntua(eva, { a4: 1200 }); assert.equal((await mira('a4', eva)).yo.puesto, 1);
  const tramposo = clave();
  assert.deepEqual(await puntua(tramposo, { a4: 4_000_004, b3: 9000, a3: 6, a5: -4, b4: '400', x9: 400, constructor: 4 }), [200, { nombre: null }], 'lo increíble no se guarda ni crea jugador');
  assert.equal((await puntua(eva, { a4: 99999999, a5: 400 }))[0], 200); assert.equal((await mira('a5')).total, 1, 'lo malo no impide guardar lo bueno');
  for (const malo of [null, {}, { marcas: 3 }]) assert.equal((await pide('PUT', eva, malo, undefined, '/puntos'))[0], 400);
  assert.equal((await pide('GET', eva, undefined, undefined, '/ranking?tabla=z'))[0], 400);
  assert.equal((await pide('PUT', null, { marcas: { a4: 4 } }, undefined, '/puntos'))[0], 401);
  const gemelos = clave(), a = await Promise.all([1, 2].map(() => puntua(gemelos, { b5: 400 })));
  assert.deepEqual(a[0], a[1], 'dos envíos a la vez crean un solo jugador'); assert.equal((await mira('b5')).total, 1);

  // Denuncias
  const fila = async () => (await mira('a4')).primeros.find(f => f.puntos === 800), { id } = await fila();
  const avisa = (c, nombre = 'Ana 1999') => pide('POST', c, { id, nombre }, undefined, '/denuncia');
  assert.equal((await avisa(clave()))[0], 403, 'hay que estar en el ranking');
  for (const c of [eva, eva, eva, ana, luis]) assert.equal((await avisa(c))[0], 200);
  assert.equal((await fila()).nombre, 'Ana 1999', 'repetir o denunciarse no cuenta');
  await avisa(gemelos, 'Otro'); assert.equal((await fila()).nombre, 'Ana 1999', 'un nombre que ya no tiene, tampoco');
  await avisa(gemelos); assert.equal((await fila()).nombre, `Jugador ${id}`, 'a la tercera vuelve al genérico');
  assert.equal((await pide('DELETE', eva))[0], 200);
  for (const x of ['a4', 'a5', 'b3']) assert.ok(!(await mira(x, eva)).yo, 'borrar quita las puntuaciones');
  assert.equal((await mira('a5')).total, 0);
  const o = await w.fetch('http://x/jugador', { method: 'OPTIONS' });
  assert.equal(o.status, 204); assert.equal(o.headers.get('Access-Control-Allow-Origin'), '*');
  assert.match(o.headers.get('Access-Control-Allow-Methods'), /GET.*POST/);
  console.log('Servidor: todo correcto');
} finally { await w.dispose(); rmSync(datos, { recursive: true, force: true }); }
