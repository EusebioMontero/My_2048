"""Compara capturas en bruto de `adb screencap` sin la barra de estado ni la de navegación.
Uso: compara.py captura.raw... Falla si alguna no muestra texto o cambia respecto a la primera."""
import struct, sys


def lee(ruta):
    b = open(ruta, "rb").read()
    w, h = struct.unpack("<II", b[:8])
    p = b[len(b) - w * h * 4:]
    return w, [p[y * w * 4:(y + 1) * w * 4] for y in range(h * 7 // 100, h * 93 // 100)]


w, base = lee(sys.argv[1])
mal = False
for ruta in sys.argv[1:]:
    _, filas = lee(ruta)
    claros = sum(f[i] > 200 and f[i + 1] > 200 and f[i + 2] > 200 for f in filas for i in range(0, w * 4, 4))
    ys = [y for y, (a, b) in enumerate(zip(base, filas)) if a != b]
    dif = [(x, y) for y in ys for x in range(w) if base[y][x * 4:x * 4 + 3] != filas[y][x * 4:x * 4 + 3]]
    caja = (min(x for x, _ in dif), dif[0][1], max(x for x, _ in dif), dif[-1][1]) if dif else None
    parte = claros / (w * len(filas))
    print(f"{ruta}: texto claro {parte:.2%}, píxeles distintos {len(dif)}, zona {caja}")
    mal |= parte < .02 or len(dif) > w * len(filas) * .002
sys.exit(mal)
