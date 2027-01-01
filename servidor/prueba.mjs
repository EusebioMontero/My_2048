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
const pide = async (method, clave, cuerpo, de = `10.0.0.${++ip}`) => {
  const r = await w.fetch('http://x/jugador', { method, headers: { 'CF-Connecting-IP': de, ...(clave && { Authorization: `Bearer ${clave}` }) }, body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });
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
  for (const malo of ['ab', 'a'.repeat(16), '<b>hola', 'a__b', '-abc', 'аdmin', '', null, 7]) assert.deepEqual(await pide('PUT', ana, { nombre: malo }), [400, { error: 'nombre' }], String(malo));
  assert.equal((await pide('PUT', ana, 'no es json'))[0], 400);
  assert.equal((await pide('PUT', ana, { nombre: 'Admin' }))[0], 409);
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
  const o = await w.fetch('http://x/jugador', { method: 'OPTIONS' });
  assert.equal(o.status, 204); assert.equal(o.headers.get('Access-Control-Allow-Origin'), '*');
  console.log('Servidor: todo correcto');
} finally { await w.dispose(); rmSync(datos, { recursive: true, force: true }); }
