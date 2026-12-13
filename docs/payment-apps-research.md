# Payment apps vs. accessibility services and overlays

Research for issue #37. Owner observation: Google Pay refuses to make a payment while Screen Time Saver's
Accessibility Service (`expo.modules.blocker.BlockerService`) is enabled.

Scope of this note: how payment apps detect an active accessibility service, and what that means for our
design. The rest of #37 (package allowlists, `ApplicationInfo.category`, default dialer/SMS roles, updatable
list without a server) was NOT researched here and is still open.

## Update after owner correction (cause is UNPROVEN)

The owner later noted the test device runs a debug build installed over USB with developer options and USB
debugging on. There are three suspects, and none is confirmed: (a) accessibility service enabled,
(b) USB debugging / developer options on, (c) debug or sideloaded build failing Play Integrity.
The "Answer in short" below was written before this and assumed (a); read it as "what is documented about (a)",
not as the diagnosis. Per-suspect findings are in the next section.

## Per-suspect findings

| Suspect | Documented way a payment app can detect it | Evidence strength |
|---|---|---|
| (a) Accessibility service enabled | Play Integrity `appAccessRiskVerdict` (`*_CAPTURING`, `*_CONTROLLING`, `*_OVERLAYS`); `AccessibilityManager.getEnabledAccessibilityServiceList`. Verified services are excluded. | Mechanism documented and applies to us. Whether Google Pay enforces it: unverified. |
| (b) USB debugging / developer options | `Settings.Global.ADB_ENABLED` and `DEVELOPMENT_SETTINGS_ENABLED` exist, but the reference says each "will always return 0 for all third-party apps". No Play Integrity verdict field covers either. | Documented: a normal third-party app cannot read them through these constants. Other routes (system properties, a privileged app, OEM APIs) were not researched; Google Pay is Google-signed, whether it gets special access is unknown. |
| (c) Debug / sideloaded build | Play Integrity `appIntegrity` and `accountDetails` verdicts are about the app that requests the token (Google Pay itself), not about other apps, so our build's signature or `debuggable` flag does not enter them. Our build only counts through app access risk: sideloaded apps get the `UNKNOWN_` prefix instead of `KNOWN_`. | Documented. So "our debug build fails integrity" is not a mechanism by itself; "our sideloaded app is an unknown app with a risky capability" is the same signal as (a). |

Sources: https://developer.android.com/reference/android/provider/Settings.Global (ADB_ENABLED,
DEVELOPMENT_SETTINGS_ENABLED), https://developer.android.com/google/play/integrity/verdicts,
https://developer.android.com/google/play/integrity/overview (app access risk "for example, by misusing the
accessibility permission"; `appRecognitionVerdict` and `appLicensingVerdict` are checks the requesting app makes
on itself).

Consequences:
- (a) and (c) are not independent: a sideloaded build with an enabled accessibility service is the worst case
  (`UNKNOWN_CAPTURING/CONTROLLING`). A Play-installed build gets `KNOWN_` but is still flagged unless the
  service is a verified accessibility tool, which we cannot be.
- (b) has no documented detection path for a third-party payment app. It is not ruled out (apps may use
  undocumented means, and the device-level `deviceIntegrity` verdict is not documented to depend on it either),
  but the evidence for it is weaker than for (a).
- The unknown that decides this is an experiment, not more reading. Isolation matrix on the Xiaomi device:
  1) everything on (baseline, expect refusal); 2) accessibility service off only; 3) USB debugging and
  developer options off only (the debug APK can stay installed); 4) both off. Whichever single change clears
  the refusal names the cause. If only (4) clears it, both contribute. Also try a release-signed build to
  separate (c) from the rest.

## Answer in short (about suspect (a) only)

1. Payment apps can and do refuse to run when a non-exempt accessibility service is active. The first-party,
   documented mechanism is the Play Integrity API "app access risk" verdict. Google Pay's exact internal check
   is not publicly documented, so that it uses this verdict is an inference, not a verified fact.
2. The verdict flags any running app with permissions that can capture the screen, control input, or draw
   overlays, and it explicitly excludes only *verified* accessibility services (ones that passed Google Play's
   enhanced accessibility review, which requires `isAccessibilityTool="true"`).
3. Play policy says apps like ours (automation, monitoring, launcher-like tools) do not qualify as accessibility
   tools. So we cannot get exempted: while the service is enabled we will keep tripping this signal.
4. Therefore an exempt list cannot fix it. The only reliable fix is to not keep an Accessibility Service
   enabled while a payment app is in use, or to not use one at all.

## Findings, with sources

### Play Integrity app access risk (the detection mechanism)
Source: https://developer.android.com/google/play/integrity/verdicts (section "App access risk verdict")

- Opt-in `environmentDetails.appAccessRiskVerdict.appsDetected` reports apps "running that have permissions
  enabled that could be used to" view the screen (`*_CAPTURING`), control the device and inputs
  (`*_CONTROLLING`), or display overlays (`*_OVERLAYS`).
- `KNOWN_` prefix = installed by Google Play or preloaded on the system partition. `UNKNOWN_` = anything else
  (sideloaded, which is how our APK is installed).
- "App access risk automatically excludes verified accessibility services that have been through an enhanced
  Google Play accessibility review (installed by any app store on the device)." Publishing on Play with
  `isAccessibilityTool="true"` (or requesting a review) is the route to that exemption.
- Remediation: the calling app can show Play's `CLOSE_UNKNOWN_ACCESS_RISK` / `CLOSE_ALL_ACCESS_RISK` dialogs
  asking the user to close the offending apps, or just block the action. The page's sample code blocks when
  the verdict contains `CAPTURING` or `CONTROLLING`.
- The verdict is only evaluated on a trustworthy device with a Play-licensed app; the app being checked
  decides whether and how strictly to enforce. That is why behaviour differs per payment app.

### Other signals a payment app can read
Source: https://developer.android.com/reference/android/view/accessibility/AccessibilityManager

- `AccessibilityManager.isEnabled()` and `getEnabledAccessibilityServiceList(feedbackTypeFlags)` return the
  accessibility state and the `AccessibilityServiceInfo` of each enabled service (package, capabilities,
  feedback type). The docs themselves warn against changing app behaviour on this state, but nothing prevents
  an app from doing it, and the list is readable without a special permission per these docs (no permission is
  listed). Whether Google Pay does this is unverified.
- Not verified from a fetched primary source (stated from general knowledge, check before relying on it):
  apps can also read `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`.

### Android's own defences that target accessibility services
Source: https://developer.android.com/privacy-and-security/risks/tapjacking

- Android 14+: views marked `accessibilityDataSensitive` (implicitly set by `filterTouchesWhenObscured="true"`)
  expose data and actions only to services declaring `android:isAccessibilityTool="true"`. Android 16+ also
  blocks `dispatchGesture` from non-tool services on those views. Payment apps are the intended users of this.
  Our service has `canRetrieveWindowContent="false"` and does not inject gestures, but it is not a declared tool.
- Android 12+: touches through untrusted overlays from another UID are blocked by default (for
  `SYSTEM_ALERT_WINDOW` windows and animations, only layers with opacity >= 0.8 are blocked); an app can call
  `Window.setHideOverlayWindows(true)` to hide `SYSTEM_ALERT_WINDOW` overlays.
- Note for our overlay: ours is an accessibility window, which this page does not say is hidden by
  `setHideOverlayWindows`. Not verified either way.
- `FLAG_SECURE` (https://developer.android.com/reference/android/view/WindowManager.LayoutParams) only stops
  screenshots / non-secure displays of that window. It does not block overlays or accessibility reads. The
  hidden `SYSTEM_FLAG_HIDE_NON_SYSTEM_OVERLAY_WINDOWS` and `HIDE_OVERLAY_WINDOWS` could not be confirmed from
  the public reference; treat them as system-only.

### Play policy on our use of the API
Source: https://support.google.com/googleplay/android-developer/answer/10964491

- Only services that help people with disabilities may be accessibility tools. Automation tools, monitoring
  apps, launchers, assistants, cleaners and password managers are explicitly listed as non-qualifying.
- Non-tool apps need a prominent in-app disclosure plus affirmative consent, and a Play Console declaration
  with a demo video (targeting API 31+).
- The page does not directly address interfering with other apps; it defers to Device and Network Abuse,
  Malware and Deceptive Behavior policies.
- Consequence: setting `isAccessibilityTool="true"` on our service would be a policy violation. Per
  `AccessibilityServiceInfo` docs (https://developer.android.com/reference/android/accessibilityservice/AccessibilityServiceInfo)
  the flag is "defined by the installer"; when false, the system also shows the user a privacy notification
  after a while.

### Alternative that avoids an enabled Accessibility Service
Source: https://developer.android.com/reference/android/app/usage/UsageStatsManager

- `UsageStatsManager.queryEvents` gives foreground-app events with `PACKAGE_USAGE_STATS` (user grants in
  Settings, `ACTION_USAGE_ACCESS_SETTINGS`). It is a polling, history-based API; it is not push-based like
  accessibility window events, so detection has latency. The reference page does not state a latency figure.
- Our app already uses `GET_USAGE_STATS` (docs/xiaomi-findings.md), so this is not a new permission.
- The doc does not cover how to draw a block screen from it. Options (a full-screen activity launch, which has
  background-launch restrictions, or a `SYSTEM_ALERT_WINDOW` overlay, which the Play Integrity verdict also
  flags as `*_OVERLAYS`) were not researched here.

## Implications for the design

- Do not rely on an exempt list to make payments work. The check is on the service being enabled, not on
  what it covers at the moment.
- Realistic options, to be decided by the owner:
  1. Drop the Accessibility Service; detect foreground app with `UsageStatsManager` and block via another
     mechanism (needs its own research; overlay permission is also a Play Integrity signal).
  2. Keep the service but have the user toggle it off for payments (Settings or the Quick Settings tile
     in the manifest, `BIND_QUICK_SETTINGS_TILE`). Android does not let an app disable its own accessibility
     service programmatically except `AccessibilityService.disableSelf()`; that API was not verified here.
     An app cannot re-enable it without the user.
  3. Accept that some payment apps will refuse while it is on.
- Not verified, needs a device test: which exact check Google Pay (and PhonePe, Paytm, bank apps) performs, and
  whether removing the service alone clears the refusal on the owner's phone (Xiaomi, HyperOS, Android 14).
  A quick test: disable the service, retry Google Pay; then re-enable it, retry.
