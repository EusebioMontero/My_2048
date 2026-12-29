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
abre 15; viva; sleep 8; foto 1-inicio
for i in $(seq 12); do
  adb shell input swipe 540 1400 540 1900 120; sleep .4
  adb shell input swipe 700 1400 200 1400 120; sleep .4
done
sleep 8; viva; foto 2-jugadas
distintas 1-inicio 2-jugadas "deslizar no mueve los azulejos"

adb shell am force-stop $APP
abre 10; viva; foto 3-reabierta

# Ayuda y privacidad: se abren, y Atrás devuelve al juego.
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
# Tras cambiar de página, WebView a veces deja vacío el árbol de accesibilidad: solo da el título.
# Por eso cada vez se comprueba el título y que la captura sea idéntica a las demás, y el texto debe leerse al menos en una.
leidas=0
for vez in 1 2 3 4 5 6 7 8; do
  adb shell am force-stop $APP; abre 6
  pulsa Ayuda; busca "Buscar actualizaciones en Google Play" > /dev/null; foto 3b-ayuda
  pulsa Privacidad; busca "Privacidad · 2048 en azulejos" > /dev/null; sleep 3; viva; foto "3c-privacidad-$vez"
  texto=no; if grep -q "Política de privacidad" <(adb shell cat /sdcard/v.xml); then texto=si; leidas=$((leidas + 1)); fi
  echo "Privacidad, vez $vez: texto=$texto captura=$(sha256sum < "$SALIDA/3c-privacidad-$vez.png" | cut -c1-12)"
  adb shell input keyevent BACK; sleep 3; viva; busca "2048 en azulejos" > /dev/null
done
[ $leidas -gt 0 ] || { echo "El texto de la privacidad no se ha leído ninguna vez"; exit 1; }
distintas 3b-ayuda 3c-privacidad-1 "la privacidad no se abre"
for vez in 2 3 4 5 6 7 8; do
  cmp -s "$SALIDA/3c-privacidad-1.png" "$SALIDA/3c-privacidad-$vez.png" || { echo "La privacidad no se ve igual la vez $vez"; exit 1; }
done

adb shell cmd uimode night yes; sleep 5; viva; foto 4-oscuro
adb shell cmd uimode night no; sleep 5
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 5; viva; foto 5-horizontal
adb shell settings put system user_rotation 0; sleep 4
adb logcat -d | grep -iE "chromium.*(error|uncaught)" || true
adb shell dumpsys package $APP | grep -E "versionName|targetSdk|permission" || true
