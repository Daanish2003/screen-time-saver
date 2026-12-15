#!/usr/bin/env bash
# Opens Chrome on a connected Android device and measures how long until the native block screen shows.
#
# Both timestamps come from the device's own logcat clock, so adb round-trip time is not counted:
#   start  = ActivityTaskManager "START ... cmp=<pkg>/..." (the launch request for the blocked app)
#   shown  = STSaverBlocker "block_shown" (logged right after the overlay window is added)
# Latency = shown - start, per run, then min / median / max.
#
# Prerequisites: a DEBUG APK (app.stillquest) is installed (the Blocklist deep link and the block_shown log
# are debug-only), onboarding is finished (Usage access, Display over other apps, Notifications granted) and
# blocking is on, i.e. the BlockerService foreground service is running. There is no Accessibility Service.
#
# Usage: scripts/measure-block-latency.sh [-s SERIAL] [-n RUNS] [-p PACKAGE]
set -euo pipefail

ADB="${ADB:-$HOME/Android/Sdk/platform-tools/adb}"
APP=app.stillquest
SERVICE=expo.modules.blocker.BlockerService
TARGET=com.android.chrome
RUNS=5
SERIAL=""

while [ $# -gt 0 ]; do
  case "$1" in
    -s) SERIAL="$2"; shift 2 ;;
    -n) RUNS="$2"; shift 2 ;;
    -p) TARGET="$2"; shift 2 ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
done

adb() { "$ADB" ${SERIAL:+-s "$SERIAL"} "$@"; }
service_running() { adb shell dumpsys activity services "$APP" | tr -d '\r' | grep -q "$SERVICE"; }

service_running || {
  echo "BlockerService is not running. Finish onboarding in the app (three permissions) so blocking is on." >&2
  exit 1
}

echo "device: $(adb shell getprop ro.product.model | tr -d '\r') (Android $(adb shell getprop ro.build.version.release | tr -d '\r'))"
echo "setting Blocklist to $TARGET via the app's JS API (deep link)"
adb shell am start -W -a android.intent.action.VIEW -d "stillquest://blocker?block=$TARGET" "$APP" >/dev/null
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
