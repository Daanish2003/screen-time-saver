# Blocking mechanisms: foreground-app detection and interruption

Research for [#36](https://github.com/Daanish2003/screen-time-saver/issues/36). Written 2026-12-14 on branch `research/blocking-mechanisms` (research only, not merged).

Sources are primary (Android developer docs, Play Console Help, Play Integrity docs) unless marked **[secondary]** (vendor help pages or reviews) or **[inference]** (my reasoning, not stated by any source).

## Short answer

1. **The cause of the Google Pay refusal is unproven.** Three suspects: (a) an enabled Accessibility Service, (b) USB debugging / developer options on, (c) a debug build installed over USB, which is not Play-recognised. No primary source says what Google Pay checks. Only suspects (a) and (c) have a documented, public detection route (Play Integrity). Suspect (b) has no documented route. The isolation test on the device is the only way to settle it.
2. **Play review is not on this app's critical path.** SPEC.md section 1 puts Play Store distribution out of scope; the app is sideloaded. Play policy only matters if that changes.
3. **If accessibility turns out to be the cause**, the realistic alternatives are UsageStats polling plus a `SYSTEM_ALERT_WINDOW` overlay (the approach One sec calls its "legacy" mode **[secondary]**), at the cost of latency, reliability and two more permissions. Keeping accessibility and disabling it on demand is possible but not automatic (see section 5).

## 1. How payment apps could detect each suspect

### (a) Accessibility Service enabled

- **Any app can see that accessibility is on, and which services.** `AccessibilityManager.isEnabled()` and `getEnabledAccessibilityServiceList(feedbackTypeFlags)` need no permission in the docs ([AccessibilityManager](https://developer.android.com/reference/android/view/accessibility/AccessibilityManager)). The same page cautions developers against changing behaviour based on this state, but nothing prevents it.
- **Google's own signal is Play Integrity `appAccessRiskVerdict`**, opt-in, for apps "running that could be used to capture the screen, display overlays, or control the device (for example, by misusing the accessibility permission)" ([overview](https://developer.android.com/google/play/integrity/overview)). Responses: `*_CAPTURING`, `*_CONTROLLING`, `*_OVERLAYS`, with a `KNOWN_` prefix for Play-installed or system apps and `UNKNOWN_` for everything else ([verdicts](https://developer.android.com/google/play/integrity/verdicts)).
- **Exemption:** the verdict "automatically excludes verified accessibility services that have been through an enhanced Google Play accessibility review", which requires publishing on Play with `isAccessibilityTool=true` or requesting a review. A sideloaded blocker is not verified, so it would show up as `UNKNOWN_CONTROLLING` / `UNKNOWN_CAPTURING` / `UNKNOWN_OVERLAYS` **[inference from the docs: our service has no review, and the install source is not Play]**. Setting `isAccessibilityTool` in our own manifest would not grant the exemption by itself (the page ties it to review), and Play policy says the flag is for tools whose primary purpose is helping people with disabilities ([policy](https://support.google.com/googleplay/android-developer/answer/10964491)).
- **Remediation the docs describe:** a payment app can show Play's `CLOSE_UNKNOWN_ACCESS_RISK` dialog asking the user to close unknown apps, or refuse the action ([verdicts](https://developer.android.com/google/play/integrity/verdicts)). The docs' own example: ask the user to disable screen-capturing apps "before allowing them to proceed".
- **Not documented:** whether Google Pay / Google Wallet actually requests this verdict, or reads the enabled-services list directly. Google Pay is a first-party app and may use signals that third-party apps cannot see. Treat as plausible, unconfirmed.
- **Not detected by this verdict:** an overlay from `SYSTEM_ALERT_WINDOW` also counts (`*_OVERLAYS`: "permissions enabled that could be used to display overlays"), so moving to an overlay does not obviously escape this check **[inference]**. That matters for the alternatives in section 3.

### (b) USB debugging / developer options on

- **Third-party apps cannot read these settings.** `Settings.Global.ADB_ENABLED` and `DEVELOPMENT_SETTINGS_ENABLED` "will always return 0 for all third-party apps" ([Settings.Global](https://developer.android.com/reference/android/provider/Settings.Global)). So an ordinary payment app cannot see them through the public API. A privileged or system app (Google Play services is one) is not bound by that statement **[inference]**.
- **Play Integrity does not list them.** Neither the verdict reference nor the overview mentions USB debugging or developer options. It names bootloader state, certified OS image and hardware-backed attestation for device integrity ([verdicts](https://developer.android.com/google/play/integrity/verdicts)). USB debugging with a locked bootloader on a stock ROM should not change `MEETS_DEVICE_INTEGRITY` **[inference]**.
- **No Google statement either way.** A search of Google's help and developer pages found no official page saying developer options or USB debugging blocks Google Pay or Wallet payments. Google's Pay API troubleshooting guide in fact tells integrators to enable USB debugging to read error logs ([troubleshooting](https://developers.google.com/pay/api/android/support/troubleshooting)), which concerns merchants integrating the API, not the consumer Google Pay app. Treat (b) as unsupported by documentation, but untested.

### (c) Debug build installed over USB (not Play-recognised)

- `appIntegrity.appRecognitionVerdict` is `PLAY_RECOGNIZED` only if the app and certificate match what Play distributes; otherwise `UNRECOGNIZED_VERSION`. `accountDetails.appLicensingVerdict` is `UNLICENSED` for a sideloaded app ([verdicts](https://developer.android.com/google/play/integrity/verdicts)).
- These verdicts describe *the app asking*, i.e. the payment app's own integrity, not ours. A different app being debug or sideloaded matters only through the app access risk verdict, where it shows as an `UNKNOWN_` prefix (installed not by Play). So (c) is not a separate check on the payment app; it amplifies (a): a Play-installed accessibility service would be `KNOWN_`, a sideloaded one `UNKNOWN_` ([verdicts](https://developer.android.com/google/play/integrity/verdicts)). Whether Google Pay treats `UNKNOWN_` more strictly than `KNOWN_` is not documented.
- Separately, the test phone itself: if its bootloader is unlocked or it is not a certified build, `deviceRecognitionVerdict` would be empty and app access risk is not evaluated at all ("The device is not trustworthy enough"). Worth ruling out, since it would explain refusal regardless of our app **[inference]**. The Xiaomi findings doc records a `release-keys` fingerprint, so this is not likely.

### Isolation test (suggested, for the ticket that will measure it)

Change one variable at a time on the device, retrying a Google Pay payment after each:

1. Baseline: current state (service on, USB debugging on, debug build).
2. Turn the Accessibility Service off only. Pay.
3. Service on, turn USB debugging and developer options off only. Pay.
4. Service on, install a signed release build (still sideloaded) in place of the debug build. Pay.
5. If still unexplained: a clean device state with none of the three, to confirm Google Pay works at all.

Also record: bootloader state, `Play Protect` status, and whether other overlay/accessibility apps are installed.

## 2. Play policy facts that apply to Accessibility

From [Play AccessibilityService policy](https://support.google.com/googleplay/android-developer/answer/10964491):

- Accessibility tools must "support people with disabilities as their primary purpose". The policy's list of non-tools includes "monitoring apps" and "automation tools". A screen-time blocker would not qualify for the tool declaration.
- Non-tools may still use the API but must show an in-app prominent disclosure with affirmative consent, which "cannot be substituted with AccessibilityService_description", and complete a declaration form with a video (apps targeting Android 12+).
- Autonomous initiate-plan-execute actions are prohibited; deterministic rule-based behaviour is not. Detect-and-overlay is closer to the latter.
- The policy page does not name screen-time apps either way. Whether review would accept a blocker is not answerable from primary sources.

So "keep Accessibility with an approved declaration" is possible only as a non-tool with disclosure and a declaration, an outcome the policy does not guarantee, and it does not exempt the service from the Play Integrity app-access-risk verdict (that exemption is for verified accessibility tools only).

## 3. Mechanism comparison

| Mechanism | Detects foreground | Interrupts | Permissions the user grants | Play policy risk | Latency / reliability | Battery |
|---|---|---|---|---|---|---|
| **Accessibility Service** (current) | `TYPE_WINDOW_STATE_CHANGED` events, passive | `TYPE_ACCESSIBILITY_OVERLAY` window, or global actions | Enable service in Settings (restricted setting for sideloaded apps on Android 13+ **[from memory, not re-verified here]**) | High for a non-tool: disclosure, declaration, possible rejection | Measured 40 to 120 ms in this repo's [Xiaomi test](xiaomi-findings.md); one sec describes it as faster and more stable than usage access **[secondary]** | Low (event-driven) |
| **UsageStats polling** | `queryEvents` returning `ACTIVITY_RESUMED` / `ACTIVITY_PAUSED` events with package name ([UsageEvents.Event](https://developer.android.com/reference/android/app/usage/UsageEvents.Event)) | Needs a second mechanism (overlay or activity launch) | Usage access (`PACKAGE_USAGE_STATS`, granted in Settings; "declaring the permission implies intention to use the API", [UsageStatsManager](https://developer.android.com/reference/android/app/usage/UsageStatsManager)) | Lower than accessibility; Play's sensitive-permissions page I fetched does not name this permission, so I cannot state a specific rule | Pull-based: you must poll, so latency is the poll interval plus event write delay; the docs give no figure. one sec calls this its "legacy approach" and lists it as less stable **[secondary]** | Medium to high with a short poll interval; needs a foreground service to stay alive |
| **Foreground service to host the poller** | n/a (hosts the poller) | n/a | Notification permission; Android 14+ requires a declared service type ([FGS types](https://developer.android.com/develop/background-work/services/fgs/service-types)). No type is a clean fit; `specialUse` is "reviewed when you submit your app in the Google Play Console"; `systemExempted` is reserved for device owners, VPNs and similar and throws otherwise | Moderate: `specialUse` needs a free-text justification and review | Persistent notification; OEM killers (MIUI, HyperOS) can still kill it | Always-on cost |
| **`SYSTEM_ALERT_WINDOW` overlay** (`TYPE_APPLICATION_OVERLAY`) | n/a | Draws above activity windows; "the system will adjust the importance of processes with this window type to reduce the chance of the low-memory-killer killing them" ([WindowManager.LayoutParams](https://developer.android.com/reference/android/view/WindowManager.LayoutParams)) | Display over other apps (special permission, user grants in Settings) | Play tells apps to send users to settings for it; no declaration found | Overlay windows are untrusted for touch passthrough (max obscuring opacity 0.8); the system may move or hide them "at anytime" | Low once shown |
| **Launch own activity** | n/a | `startActivity` from background is restricted since Android 10 | None extra, but exempt only if the app has a visible window, `SYSTEM_ALERT_WINDOW`, or other listed cases ([background starts](https://developer.android.com/guide/components/activities/background-starts)) | Low | SPEC section 3 already records that MIUI denies the launch and shows the blocked app for about 0.5 s | None |
| **Device owner `setPackagesSuspended`** | n/a | Suspends the app outright | Device owner / profile owner provisioning ("Called by device or profile owners to suspend packages", [DevicePolicyManager](https://developer.android.com/reference/android/app/admin/DevicePolicyManager)) | Not a Play-distribution path | Strong enforcement, no overlay needed; provisioning normally needs a fresh device or `adb dpm set-device-owner` with no accounts **[from memory, not verified here]** | None |

### Android 14 / 15 / 16 background-launch limits (from [background starts](https://developer.android.com/guide/components/activities/background-starts))

- Restrictions on starting activities from the background exist since Android 10. Exemptions include a visible window, the `SYSTEM_ALERT_WINDOW` permission, a system-sent `PendingIntent`, and being bound by an allowed service.
- Apps targeting Android 14 no longer grant their background-launch privileges by default when sending a `PendingIntent`; Android 15 targets must opt in as creator too.
- Android 16 adds a StrictMode detector for blocked launches. There is a task-hijacking rule for target SDK 37.
- Consequence: launching our own activity from a service is workable only if the overlay permission is granted or a window is visible. An accessibility overlay avoids the question entirely, which is why SPEC chose it.

## 4. What approved apps do

Third-party, not primary sources, and not independently verified:

- **one sec**: accessibility is the recommended mode. A "legacy" path uses usage access, selected by tapping "Learn more" then "ignore accessibility service" on the permission screen ([one sec help](https://tutorials.one-sec.app/en/articles/3148866)). It also needs the overlay permission **[secondary]**.
- **ScreenZen**: a review of its permissions lists usage access, display over other apps, accessibility and a battery exemption **[secondary, from a review site; no ScreenZen developer document found]**.
- **Stay Focused**: not researched; no source retrieved.
- I did not find what these apps declared in their Play accessibility declarations. That is not public.

The pattern is that production blockers combine accessibility (detection) with an overlay (interruption), and keep usage access as a fallback. None of the three sources says how these apps behave with banking or payment apps.

## 5. Options if accessibility is confirmed as the cause

- **Disable on demand.** `AccessibilityService.disableSelf()` exists and a service "stops either when the user turns it off in device settings or when it calls disableSelf()". Starting is "triggered exclusively by the user explicitly turning the service on in device settings" ([AccessibilityService](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)). So the app can switch itself off but the user must switch it back on by hand; useful as a "payment mode" but weak for a blocker that must stay on.
- **Switch to UsageStats plus overlay.** Removes the accessibility signal. Note the `*_OVERLAYS` verdict above: the overlay permission is also flagged by app access risk **[inference]**, so this may not fix a Play Integrity based refusal. It would fix a direct enabled-service check.
- **Device owner suspend.** Avoids both signals but is heavy provisioning and not compatible with a phone with accounts set up **[from memory]**.
- **Do nothing.** If the isolation test shows the cause is USB debugging or the debug build, the existing design stands, and a signed release build with debugging off is the fix.

## 6. Open questions and limits

- Whether Google Pay performs any of these checks is undocumented; everything about its behaviour is an inference from Play Integrity docs.
- Android 13+ restricted-settings behaviour for sideloaded accessibility services was not confirmed from a primary source in this pass (the Android 13 behaviour-changes page I fetched has no such section).
- Latency of usage-event polling has no figure in primary docs; it needs measuring on the Xiaomi device if that route is considered.
- Play permission policy for `PACKAGE_USAGE_STATS` specifically was not found in the pages retrieved.
