import '../../reglas.js';

// El robot de los duelos: rival cuando no hay nadie más. Recibe los mismos azulejos que el jugador y no sabe cuáles vendrán.
const { desliza } = globalThis.REGLAS;
const cero = () => 0;

/** Valora un tablero: mejor cuantas más casillas libres y cuanto más arrinconados y en orden estén los azulejos grandes. */
function valora(n, t) {
  let v = 30 * (n * n - t.length);
  for (const { v: a, p } of t) {
    const f = Math.floor(p / n), c = p % n;
    v += Math.log2(a) ** 2 * (f * 1.5 + (f % 2 === (n - 1) % 2 ? n - 1 - c : c) * .5);
  }
  return v;
}
const salidas = (n, t) => [3, 0, 2, 1].map(d => ({ d, ...desliza(n, { t, x: 0 }, d, cero) })).filter(r => r.moved);

/** Dirección que elige, mirando dos jugadas por delante; nada si no puede moverse. */
export function elige(n, t) {
  let mejor, max = -Infinity;
  for (const r of salidas(n, t)) {
    const v = r.gain + Math.max(valora(n, r.out) - 500, ...salidas(n, r.out).map(s => s.gain + valora(n, s.out)));
    if (v > max) { max = v; mejor = r.d; }
  }
  return mejor;
}
/** Lo que tarda en hacer la jugada siguiente: al ritmo de una persona, no al de una máquina. */
export const piensa = () => 500 + Math.random() * 700;
