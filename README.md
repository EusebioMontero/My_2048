# 2048 en azulejos

Una versión del juego 2048 en la que cada número es un azulejo pintado distinto.

**Jugar:** https://eusebiomontero.github.io/My_2048/

## Cómo se juega

- Desliza el dedo, o usa las flechas o WASD, para mover todos los azulejos. Dos iguales que chocan se unen.
- El interruptor «Avanzado» cambia de modo. El **básico** es el 2048 clásico, con deshacer gratis. El **avanzado** añade monedas, huecos y ×2.
- Hay tres tableros: 3×3 (objetivo 512, o 256 en básico), 4×4 (2048) y 5×5 (8192). Cada modo y tablero guarda su partida y su récord.
- **Monedas** (modo avanzado). Se ganan con hitos (llegar al 128 da 10, al 256 da 20, y así) y con combos (varias uniones en una jugada). Se empieza con 20.
- **Deshacer** cuesta 5 monedas y también revierte las monedas ganadas o gastadas en esa jugada. Recuperar la partida anterior tras pulsar «Nueva partida» es gratis.
- **Huecos.** Bajo el tablero hay una fila de huecos. Llegar al 128, 256, 512... los pone a la venta por 25, 50, 100... monedas. Duran una partida.
- **×2** duplica un azulejo. Cuesta la mitad de su valor, con un mínimo de 10, y no da puntos ni monedas.
- **Colecciones de azulejos.** La andaluza se desbloquea con el 512, la portuguesa con el 1024 y la modernista con el 2048.

Se puede instalar en el móvil y jugar sin conexión. Todo se guarda en el navegador de cada dispositivo.

## Desarrollo

No hay dependencias ni compilación.

- `index.html`: reglas, pantalla y economía. Los precios y premios están juntos, bajo «Economía».
- `azulejos.js`: dibujo de los azulejos y lista de colecciones.
- `sw.js`: copia para jugar sin conexión. Si añades o renombras archivos, actualiza su lista y sube el número de versión.

Las tipografías de `fonts/` (Caprasimo y Figtree) tienen licencia SIL Open Font License 1.1.
