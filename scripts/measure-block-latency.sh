#!/usr/bin/env bash
# Opens Chrome on a connected Android device and measures how long until the native block screen shows.
#
# Both timestamps come from the device's own logcat clock, so adb round-trip time is not counted:
#   start  = ActivityTaskManager "START ... cmp=<pkg>/..." (the launch request for the blocked app)
#   shown  = STSaverBlocker "block_shown" (logged right after the overlay window is added)
# Latency = shown - start, per run, then min / median / max.
#
# Prerequisites: a DEBUG APK is installed (the Blocklist deep link is ignored in release builds; on a
# release build set the Blocklist in the app and the link step is a no-op) (com.anonymous.screentimesaver) and the
# "Screen Time Saver" accessibility service is switched on (see --enable-service).
#
# Usage: scripts/measure-block-latency.sh [-s SERIAL] [-n RUNS] [-p PACKAGE] [--enable-service] [--disable-service]
set -euo pipefail

ADB="${ADB:-$HOME/Android/Sdk/platform-tools/adb}"
APP=com.anonymous.screentimesaver
SERVICE="$APP/expo.modules.blocker.BlockerService"
TARGET=com.android.chrome
RUNS=5
SERIAL=""
ACTION=measure

while [ $# -gt 0 ]; do
  case "$1" in
    -s) SERIAL="$2"; shift 2 ;;
    -n) RUNS="$2"; shift 2 ;;
    -p) TARGET="$2"; shift 2 ;;
    --enable-service) ACTION=enable; shift ;;
    --disable-service) ACTION=disable; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
done

adb() { "$ADB" ${SERIAL:+-s "$SERIAL"} "$@"; }
enabled_services() { adb shell settings get secure enabled_accessibility_services | tr -d '\r'; }

if [ "$ACTION" = enable ]; then
  cur=$(enabled_services); [ "$cur" = null ] && cur=""
  case ":$cur:" in *":$SERVICE:"*) ;; *) adb shell settings put secure enabled_accessibility_services "${cur:+$cur:}$SERVICE" ;; esac
  adb shell settings put secure accessibility_enabled 1
  echo "service enabled: $(enabled_services)"; exit 0
fi
if [ "$ACTION" = disable ]; then
  new=$(enabled_services | tr ':' '\n' | grep -vxF "$SERVICE" | paste -sd: - || true)
  if [ -n "$new" ]; then adb shell settings put secure enabled_accessibility_services "$new"
  else adb shell settings delete secure enabled_accessibility_services; fi
  echo "service disabled: $(enabled_services)"; exit 0
fi

case ":$(enabled_services):" in
  *":$SERVICE:"*) ;;
  *) echo "Accessibility service is off. Run with --enable-service, or switch on 'Screen Time Saver' in Settings > Accessibility." >&2; exit 1 ;;
esac

echo "device: $(adb shell getprop ro.product.model | tr -d '\r') (Android $(adb shell getprop ro.build.version.release | tr -d '\r'))"
echo "setting Blocklist to $TARGET via the app's JS API (deep link)"
adb shell am start -W -a android.intent.action.VIEW -d "screen-time-saver://blocker?block=$TARGET" "$APP" >/dev/null
sleep 2

results=()
for i in $(seq 1 "$RUNS"); do
  adb shell input keyevent KEYCODE_HOME; sleep 1.5
  adb logcat -c
  adb shell monkey -p "$TARGET" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 2.5
  log=$(adb logcat -d -v epoch | tr -d '\r')
  start=$(grep -E "START u[0-9]+ .*cmp=$TARGET/" <<<"$log" | head -1 | awk '{print $1}')
  shown=$(grep -E "STSaverBlocker.*block_shown pkg=$TARGET" <<<"$log" | head -1 | awk '{print $1}')
  if [ -z "$start" ] || [ -z "$shown" ]; then
    echo "run $i: FAILED (start='${start:-none}' shown='${shown:-none}'); the block screen did not show"
    continue
  fi
  ms=$(awk -v a="$start" -v b="$shown" 'BEGIN{printf "%d", (b-a)*1000}')
  echo "run $i: block screen shown ${ms} ms after launching $TARGET"
  results+=("$ms")
  adb shell input keyevent KEYCODE_HOME; sleep 1
done

[ "${#results[@]}" -gt 0 ] || { echo "no successful runs" >&2; exit 1; }
printf '%s\n' "${results[@]}" | sort -n | awk '{a[NR]=$1} END{printf "runs ok: %d/'"$RUNS"'  min %d ms  median %d ms  max %d ms\n", NR, a[1], a[int((NR+1)/2)], a[NR]}'
