// Reúne en web/ los archivos del juego para que el entorno de pruebas los sirva junto al servidor. Lo lanza wrangler.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
const raiz = new URL('../', import.meta.url), web = new URL('web/', import.meta.url);
mkdirSync(web, { recursive: true });
for (const a of ['index.html', 'azulejos.js', 'reglas.js', 'privacidad.html', 'manifest.json', 'fonts', 'icons']) cpSync(new URL(a, raiz), new URL(a, web), { recursive: true });
