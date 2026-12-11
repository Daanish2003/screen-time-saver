# Accessibility blocking spike (throwaway)

Branch `spike/accessibility-blocking`. Never merged. It exists to answer the device-test ticket
("Does Accessibility blocking hold up on the owner's real phone?").

**Status: written but not compiled.** The Kotlin has not been built (no JDK 17 / Android SDK on the dev
machine when this was written), and nothing has run on a device. Expect a compile fix or two.

## What is in it
- `modules/blocker/`: local Expo module (Android only). `BlockerService` is an AccessibilityService that
  listens to `TYPE_WINDOW_STATE_CHANGED`, matches the foreground package against a blocklist and then does one of:
  - `overlay`: shows a native `TYPE_ACCESSIBILITY_OVERLAY` block screen (10s countdown, Go back, 5-minute Pass);
  - `launchApp`: starts our React Native app on `screen-time-saver://spike-block?pkg=...` (tests the rich RN block screen);
  - `home`: just sends the user Home.
- `app/spike-blocker.tsx`: control panel (service status, open settings, package + mode, live event log).
- `app/spike-block.tsx`: the RN block screen used by `launchApp` mode.
- Every decision is written to an event log with epoch-ms timestamps and measured lags.

## Setup (once)
JDK 17, Android SDK (platform-tools for `adb`, build-tools, a platform), `ANDROID_HOME` set; phone with USB debugging; `adb devices` lists it.

## Build and run
```
bun install
cd apps/native
bunx expo prebuild --platform android --clean
bunx expo run:android            # builds and installs the dev client
adb shell am start -a android.intent.action.VIEW -d "screen-time-saver://spike-blocker" com.anonymous.screentimesaver
```

## Tests (record each answer on the ticket)
1. Enable the service (panel button 1). If it is greyed out ("restricted setting"), use button 1b, then ⋮ → Allow restricted settings, and retry. What did it take?
2. Set package (default Chrome), mode `overlay`, Save. Open that app: does the overlay show? Read `overlay_shown add_view_ms` and `lag_ms` in the log; note the visible flash by eye.
3. Switch to `launchApp`, repeat: does our RN screen come to the front? Look for `launchApp_FAILED` (background-activity-start restrictions) vs `launchApp_started`. Is the delay acceptable?
4. Force-stop the spike app (Settings → App info → Force stop), open the blocked app: still blocked? Look for `service_connected` in the log.
5. Reboot, open the blocked app without launching ours: blocked? (`service_connected` after boot.)
6. Leave the phone idle 30 min with battery saver on, then off: still blocked?
7. Note phone make, Android version, and any battery / autostart setting you changed.
