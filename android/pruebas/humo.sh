#!/usr/bin/env bash
# Instala el APK en el emulador conectado, juega unas jugadas y comprueba que la partida se conserva.
# Uso: humo.sh app.apk carpeta-de-capturas
set -euo pipefail
APK=$1; SALIDA=$2; APP=io.github.eusebiomontero.azulejos2048
mkdir -p "$SALIDA"
foto() { adb exec-out screencap -p > "$SALIDA/$1.png"; }
abre() { adb shell am start -W -n $APP/.JuegoActivity; sleep "${1:-6}"; }
viva() { adb shell pidof $APP > /dev/null || { echo "La app se ha cerrado"; adb logcat -d -b crash; exit 1; }; }
distintas() { ! cmp -s "$SALIDA/$1.png" "$SALIDA/$2.png" || { echo "$1 y $2 son iguales: $3"; exit 1; }; }

adb shell settings put global window_animation_scale 0
adb shell settings put global sysui_demo_allowed 1
demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }
demo enter; demo clock -e hhmm 1200; demo battery -e level 100 -e plugged false; demo notifications -e visible false

adb install -r "$APK"
adb logcat -c
busca() {   # escribe el centro del elemento de la pantalla con ese texto
  local i n
  for i in $(seq 10); do
    adb shell rm -f /sdcard/v.xml       # si el volcado falla, no se lee el anterior
    adb shell uiautomator dump /sdcard/v.xml > /tmp/volcado.txt 2>&1 || true
    n=$(adb shell cat /sdcard/v.xml 2> /dev/null | tr '>' '\n' | grep -E "(text|content-desc)=\"$1\"" | head -1 | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/') || true
    if [ -n "$n" ]; then set -- $n; echo "$((($1 + $3) / 2)) $((($2 + $4) / 2))"; return; fi
    sleep 2
  done
  { echo "No aparece «$1». Volcado: $(cat /tmp/volcado.txt)"
    echo "En pantalla:"; adb shell cat /sdcard/v.xml | tr '>' '\n' | grep -oE '(package|text|content-desc)="[^"]+"' | uniq | head -40
    adb shell dumpsys activity activities | grep -E "ResumedActivity|mCurrentFocus"
    adb logcat -d | grep -E "chromium|azulejos2048|ActivityTaskManager" | tail -40; } >&2 || true
  foto error; return 1
}
pulsa() { local xy; xy=$(busca "$1"); adb shell input tap $xy; sleep 2; }

abre 15; viva; sleep 8; foto 1-inicio
# Antes de que pase un minuto y se envíe el primer récord, sale del ranking: la prueba no debe dejar jugadores en el servidor real.
pulsa "Tu nombre: Jugador. Cambiar"; pulsa "No salir en el ranking"; busca "Ya no sales en el ranking." > /dev/null
pulsa Cerrar
for i in $(seq 12); do
  adb shell input swipe 540 1400 540 1900 120; sleep .4
  adb shell input swipe 700 1400 200 1400 120; sleep .4
done
sleep 8; viva; foto 2-jugadas
distintas 1-inicio 2-jugadas "deslizar no mueve los azulejos"

adb shell am force-stop $APP
abre 10; viva; foto 3-reabierta

# Nombre de usuario: la app llega al servidor real. Un nombre que solo rechaza el servidor no deja datos en él.
adb shell am force-stop $APP; abre 6
pulsa Ayuda; pulsa "Poner nombre de usuario"; pulsa "Nombre de usuario"
adb shell input text "a--b"; adb shell input keyevent ENTER; sleep 3; foto 3d-nombre
busca "Ese nombre no vale.*" > /dev/null || { echo "La app no conecta con el servidor de nombres"; exit 1; }

# Ayuda y privacidad: se abren, y Atrás devuelve al juego.
# Tras cambiar de página, WebView a veces deja vacío el árbol de accesibilidad: solo da el título.
# Por eso cada vez se comprueban el título y la imagen, y el texto debe leerse al menos en una.
leidas=0; CRUDAS=$(mktemp -d)
for vez in 1 2 3 4 5 6; do
  adb shell am force-stop $APP; abre 6
  pulsa Ayuda; busca "Buscar actualizaciones en Google Play" > /dev/null; foto 3b-ayuda
  pulsa Privacidad; busca "Privacidad · 2048 en azulejos" > /dev/null; sleep 3; viva
  foto "3c-privacidad-$vez"; adb exec-out screencap > "$CRUDAS/$vez.raw"
  texto=no
  for i in 1 2 3 4; do                  # desplazar la página obliga a WebView a rehacer el árbol vacío
    if grep -q "Política de privacidad" <(adb shell cat /sdcard/v.xml); then texto=si; leidas=$((leidas + 1)); break; fi
    case $i in
      1) adb shell input swipe 540 1500 540 1300 200;;
      2) adb shell input swipe 540 1300 540 1500 200;;
      3) adb shell input keyevent SLEEP; sleep 1; adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard; sleep 2;;   # al volver a mostrarse, la página se anuncia de nuevo
    esac
    sleep 1; adb shell uiautomator dump /sdcard/v.xml > /tmp/volcado.txt 2>&1 || true
  done
  echo "Privacidad, vez $vez: texto=$texto"
  [ $texto = si ] || { adb shell cat /sdcard/v.xml | tr '>' '\n' | grep -oE '(class|package|text|content-desc)="[^"]+"' | uniq | head -20 | tr '\n' ' '; echo; }
  adb shell input keyevent BACK; sleep 3; viva; busca "2048 en azulejos" > /dev/null
done
[ $leidas -gt 0 ] || { echo "El texto de la privacidad no se ha leído ninguna vez"; exit 1; }
python3 "$(dirname "$0")/compara.py" "$CRUDAS"/*.raw || { echo "La privacidad no se ve igual todas las veces"; exit 1; }

adb shell cmd uimode night yes; sleep 5; viva; foto 4-oscuro
adb shell cmd uimode night no; sleep 5
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 5; viva; foto 5-horizontal
adb shell settings put system user_rotation 0; sleep 4
adb logcat -d | grep -iE "chromium.*(error|uncaught)" || true
adb shell dumpsys package $APP | grep -E "versionName|targetSdk|permission" || true
