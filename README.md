# 2048 en azulejos

Una versión del juego 2048 en la que cada número es un azulejo pintado distinto.

**Jugar:** https://eusebiomontero.github.io/My_2048/

**App para Android:** [descargar el APK](https://eusebiomontero.github.io/My_2048/2048-azulejos.apk) (Android 8 o posterior)

## Cómo se juega

- Desliza el dedo, o usa las flechas o WASD, para mover todos los azulejos. Dos iguales que chocan se unen.
- El interruptor «Avanzado» cambia de modo. El **básico** es el 2048 clásico, con deshacer gratis. El **avanzado** añade monedas, huecos, duplicar y romper.
- Hay tres tableros: 3×3 (objetivo 512, o 256 en básico), 4×4 (2048) y 5×5 (8192). Cada modo y tablero guarda su partida y su récord.
- Al llegar al objetivo, en básico la partida termina y en avanzado puedes seguir.
- **Monedas** (modo avanzado). Se ganan con hitos (llegar al 128 da 8, al 256 da 16, y así) y con combos (varias uniones en una jugada). Se empieza con 20.
- **Explosiones.** En los dos modos, las uniones de un combo estallan una tras otra, de la menor a la mayor y cada vez con más fuerza. No detienen el juego.
- **Cadenas.** Si el azulejo que sale de una unión se vuelve a unir en la jugada siguiente (2 y 2, luego 4 y 4, luego 8 y 8...), la cadena sube a ×2, ×3, ×4... y estalla cada vez con más fuerza. Se corta cuando una jugada no la continúa. En avanzado, el ×4 da 1 moneda, el ×5 da 2, el ×6 da 3... Usar una herramienta no la corta.
- **Deshacer** cuesta 6 monedas y también revierte las monedas ganadas o gastadas en esa jugada. Recuperar la partida anterior tras pulsar «Nueva partida» es gratis.
- **Huecos.** Bajo el tablero hay una fila de huecos. Llegar al 128, 256, 512... los pone a la venta por 30, 60, 120... monedas. Duran una partida.
- **Duplicar** convierte un azulejo en el siguiente. Cuesta 12 monedas, sea cual sea el azulejo, y no da puntos ni monedas.
- **Romper.** El martillo quita un azulejo por 20 monedas. El mayor no se puede romper, salvo que haya otro igual.
- **Precios que suben.** Cada vez que duplicas, duplicar se encarece en la mitad de su precio inicial (12, 18, 24...), y lo mismo pasa al romper (20, 30, 40...). Cada herramienta lleva su cuenta, y las dos vuelven al precio inicial en la partida siguiente. Deshacer también deshace la subida. El botón de cada una muestra lo que cuesta el próximo uso.
- **Colecciones de azulejos.** La andaluza se desbloquea con el 512, la portuguesa con el 1024 y la modernista con el 2048. La hidráulica (80 monedas), la mudéjar (120), la otomana (160) y la japonesa (200) se compran.
- **Logros.** Hay 18, en el botón de la copa: 12 para los dos modos y 6 para el avanzado. Se guardan en el dispositivo, no se pierden al deshacer y no dan monedas.

- **Ranking.** El botón del podio muestra los 50 mejores récords de cada modo y tamaño de tablero, y tu puesto. Los récords se envían solos cuando hay conexión; el juego avisa antes del primer envío y se puede salir del ranking en cualquier momento.
- **Nombre de usuario.** Aparece bajo el título, y tocándolo se cambia. Quien no elige uno sale como «Jugador» y un número. Un nombre válido:
  - tiene de 3 a 15 caracteres, con al menos 3 letras o números;
  - usa solo letras (también con tilde y «ñ») y números, separados por un espacio, un guion o un guion bajo, nunca seguidos ni al principio o al final;
  - es único, sin distinguir mayúsculas, tildes ni separadores;
  - no está reservado («admin», «soporte»...) ni imita los genéricos («Jugador 12»);
  - no es ofensivo, tampoco disimulado con números. Los que se cuelen se pueden denunciar en el ranking: con tres denuncias de jugadores distintos, el nombre pasa a ser el genérico.

Se puede instalar en el móvil y jugar sin conexión. Todo se guarda en el navegador de cada dispositivo, salvo el nombre y los récords del ranking, que están también en el servidor. El botón «?» abre la ayuda, con la guía, la privacidad y las novedades. En la app de Android también lleva a su ficha de Google Play para buscar actualizaciones.

## Desarrollo

La web no tiene dependencias ni compilación.

- `index.html`: reglas, pantalla y economía. Los precios y premios están juntos, bajo «Economía», y los logros, bajo «Logros».
- `azulejos.js`: dibujo de los azulejos y lista de colecciones.
- `sw.js`: copia para jugar sin conexión. Si añades o renombras archivos, actualiza su lista y sube el número de versión.
- `privacidad.html`: política de privacidad, enlazada desde Google Play.
- `servidor/`: el servidor de los nombres y el ranking, un Worker de Cloudflare con una base de datos D1.
- `android/`: la app. Es una pantalla que muestra los mismos archivos de la web, que se copian dentro al compilar.

### Servidor de nombres y ranking

`servidor/wrangler.toml` lleva el identificador de la base de datos D1, y `SERVIDOR`, en `index.html`, la dirección del Worker. Si `SERVIDOR` está vacío, el juego no muestra el nombre ni el ranking. Las tablas se crean solas. Las palabras prohibidas están en `servidor/src/palabras.js`. Las puntuaciones imposibles se descartan, pero una inventada y creíble no se puede detectar: hay que borrarla a mano de la tabla `puntuaciones`. Para probarlo en local: `cd servidor && npm ci && npm run prueba`.

Cloudflare lo publica al cambiar `main`, con el repositorio conectado al Worker `juego-2048` y `servidor` como directorio raíz.

### Publicar una versión de Android

1. En `index.html`, sube `VERSION` y escribe `NOVEDADES`: se muestran una vez tras actualizar, también en la web. En `android/app/build.gradle`, sube `versionCode`.
2. Al subir el cambio, el flujo «Android» de GitHub Actions compila, prueba en un emulador y guarda el APK y el AAB sin firmar en el artefacto `sin-firmar` de la ejecución.
3. Firma los dos con la clave del juego, que no está en este repositorio: el APK con `apksigner` y el AAB con `jarsigner`.
4. Sustituye `2048-azulejos.apk` por el APK firmado y sube el AAB a Google Play.

Las tipografías de `fonts/` (Caprasimo y Figtree) tienen licencia SIL Open Font License 1.1.
