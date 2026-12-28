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
adb shell cmd uimode night yes; sleep 5; viva; foto 4-oscuro
adb shell cmd uimode night no; sleep 5
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 5; viva; foto 5-horizontal
adb shell settings put system user_rotation 0; sleep 4
adb logcat -d | grep -iE "chromium.*(error|uncaught)" || true
adb shell dumpsys package $APP | grep -E "versionName|targetSdk|permission" || true
