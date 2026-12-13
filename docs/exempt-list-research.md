# Identifying payment, phone and emergency apps on-device (exempt list)

Research for issue #46. Follows `docs/payment-apps-research.md` on branch `research/payment-apps`, which found that
an exempt list cannot make payment apps tolerate an enabled Accessibility Service. This note is only about the
separate question: if we want to exempt such apps from *our blocking*, how do we recognise them and keep the list current?

## Answer in short

1. `ApplicationInfo.category` cannot identify payment apps. The constants are only ACCESSIBILITY, AUDIO, GAME, IMAGE,
   MAPS, NEWS, PRODUCTIVITY, SOCIAL, UNDEFINED, VIDEO. There is no finance or payments category. The value comes from
   the app's manifest `appCategory`, else an installer hint; many apps are UNDEFINED.
2. Roles are the reliable signal for phone, SMS, assistant, home and emergency. A third-party app cannot ask
   RoleManager who holds a role (the public API only has `isRoleHeld` for the *calling* app), but it can use
   `TelecomManager.getDefaultDialerPackage()` / `getSystemDialerPackage()` and `Telephony.Sms.getDefaultSmsPackage()`.
   Emergency calling is best handled by dialer exemption plus not blocking `ACTION_DIAL` / the emergency role holder
   (holder lookup not public; see open items).
3. Payment, banking and UPI apps have no on-device marker, so a curated package-name list is required. Discovery by
   intent signature (`upi://pay`) lets us find installed UPI apps without knowing names, and does not need
   `QUERY_ALL_PACKAGES`.
4. Keeping the list current without a server: ship it bundled in the app, update it with app releases. Play permits
   updating interpreted JS shipped via the app framework only if it does not violate policy; plain data fetched from
   a remote source is not addressed by the policy page. A remote-config-free design is a bundled list plus
   intent-signature discovery plus user-editable additions.
5. Package visibility is the real constraint. On Android 11+ we only see packages we declare in `<queries>` (by
   package name or intent signature) unless we hold `QUERY_ALL_PACKAGES`, which Play restricts and which an app
   blocker may struggle to justify.

## Findings, with sources

### ApplicationInfo.category
Source: https://developer.android.com/reference/android/content/pm/ApplicationInfo
- Constants: CATEGORY_ACCESSIBILITY, AUDIO, GAME, IMAGE, MAPS, NEWS, PRODUCTIVITY, SOCIAL (messaging, communication,
  email), UNDEFINED, VIDEO. No payments/finance.
- "Set from the `R.attr.appCategory` attribute in the manifest. If the manifest doesn't define a category, this value
  may have been provided by the installer via `PackageManager.setApplicationCategoryHint(String,int)`."
- Conclusion: it can optionally hint at messaging (SOCIAL) but is too coarse (also covers email, social networks) and
  developer-controlled. Not usable for payments.

### Roles and default apps
Sources: https://developer.android.com/reference/android/app/role/RoleManager ,
https://developer.android.com/reference/android/telecom/TelecomManager ,
https://developer.android.com/reference/android/provider/Telephony.Sms
- RoleManager constants exist for ASSISTANT, BROWSER, CALL_REDIRECTION, CALL_SCREENING, DIALER, EMERGENCY, HOME, NOTES,
  SMS, WALLET and others. "The list of available roles might change with a system app update", so check
  `isRoleAvailable`.
- The only holder query is `isRoleHeld(role)`: "whether the calling application is holding a particular role".
  The public reference lists no method to get another app's role holder.
- `TelecomManager.getDefaultDialerPackage()`: package name of the default dialer or null.
  `getSystemDialerPackage()`: the system-provided phone app, or null.
- `Telephony.Sms.getDefaultSmsPackage(Context)`: default SMS package or null. Per the docs, on Android 11+ the app
  must declare `<queries><intent><action android:name="android.provider.Telephony.SMS_DELIVER"/></intent></queries>`.
- ROLE_WALLET is documented as the NFC card emulation wallet role; ROLE_EMERGENCY has no description beyond its name.
- Not verified: permissions required by the Telecom getters on current API levels (the fetched page was truncated),
  and any public way to read the ASSISTANT, HOME, WALLET or EMERGENCY holder. `Intent.ACTION_MAIN` + `CATEGORY_HOME`
  via `resolveActivity` is the documented-style route for home, not verified here.

### Package visibility (what we can even see)
Sources: https://developer.android.com/training/package-visibility ,
https://developer.android.com/training/package-visibility/automatic ,
https://developer.android.com/training/package-visibility/declaring ,
https://support.google.com/googleplay/android-developer/answer/10158779
- Targeting API 30+, `getPackageInfo`, `queryIntentActivities`, `getInstalledApplications` return filtered results.
- Declare `<queries>` with `<package android:name=.../>` for known names, or `<intent>` for an intent signature.
  `<intent>` needs exactly one `<action>`; `scheme`, `host` and `mimeType` may each appear at most once; wildcards
  allowed for scheme/host. So a signature like action VIEW + scheme `upi` + host `pay` is expressible.
- A declared `<package>` makes that app appear in results of any query matching its components.
- Automatically visible: own app, certain system packages (`adb shell dumpsys package queries`, `forceQueryable`
  section), installer, and apps that interact with us. Launching or starting another app is allowed regardless of
  visibility.
- `QUERY_ALL_PACKAGES`: Play says permitted uses are device search, antivirus, file managers, browsers, and apps
  that must discover all apps for awareness or interoperability; not allowed if "the required task can be done with a
  less broad app-visibility method". Needs a Play Console declaration. Android docs list accessibility apps, browsers,
  device management, security and antivirus as appropriate. The policy page does not name app blockers or digital
  wellbeing, so approval is uncertain. Our existing `<queries>` block in
  `apps/native/modules/blocker/android/src/main/AndroidManifest.xml` is empty.
- Consequence: design the exempt list as `<queries>` entries (package names plus intent signatures), not as a scan of
  all apps.

### UPI apps
Source: https://developers.google.com/pay/india/api/android/in-app-payments
- UPI apps are invoked by a deep link: scheme `upi`, authority `pay`, params `pa`, `pn`, `mc`, `tr`, `tn`, `am`,
  `cu`, `url`. Google's sample targets Google Pay by `setPackage`. It says "NPCI requires that you support the
  generic intent call in all cases" (the unpackaged intent, resolved to every handler).
- Inference (not stated by the source): any installed UPI app handles `upi://pay`, so
  `queryIntentActivities(ACTION_VIEW, upi://pay)` with a matching `<queries><intent>` would enumerate installed UPI
  apps without a hard-coded list. Needs a device test. The NPCI linking spec PDF could not be read through the fetch
  tool, so the deep-link contract is cited only via Google's page.
- Banks and wallets that do not handle `upi://pay` (card apps, net banking) would not be found this way and need
  the bundled package list.

### Keeping the list current without a server
Source: https://support.google.com/googleplay/android-developer/answer/9888379
- Apps "may not download executable code (such as dex, JAR, .so files) from a source other than Google Play", and
  may not update themselves other than via Play. The restriction does not cover code in a VM or interpreter that
  indirectly accesses Android APIs. Interpreted code loaded at runtime "must not allow potential violations of Google
  Play policies".
- The page does not address fetching plain data. A package-name list is data, not code, so it is not obviously
  affected, but a remote fetch contradicts the "remote-config-free" requirement of the issue anyway.
- Options that need no server: (1) list bundled in the app and refreshed each release; (2) intent-signature
  discovery (above) so new UPI apps need no release; (3) a user-visible "apps never blocked" picker so the user can add
  a bank app we missed; (4) roles/default-app lookups for phone and SMS, which are always current.

## Recommendation

- Phone and SMS: resolve default dialer, system dialer and default SMS app at runtime and always exempt them.
- Emergency: never block the dialer or emergency calling surfaces; treat it as part of the dialer exemption plus an
  explicit package list of OEM emergency apps (needs device survey).
- Payments/banking: bundled package-name list in the app, plus a `upi://pay` intent-signature query, plus a user-managed
  extras list. Add all of these to `<queries>`; do not request `QUERY_ALL_PACKAGES`.
- Do not use `ApplicationInfo.category` for anything except, at most, an optional SOCIAL hint for messaging.

## Open items (not verified)
- Permission requirements and behaviour of the Telecom getters on Android 14/HyperOS.
- Whether a public API exposes holders of ASSISTANT/HOME/WALLET/EMERGENCY roles.
- Whether the `upi://pay` signature in `<queries>` actually lists PhonePe, Paytm, bank apps on the test device.
- Whether Play approves `QUERY_ALL_PACKAGES` for an app blocker (we recommend avoiding the question).
- The actual package names of Indian UPI and bank apps: this note deliberately lists none, because no primary source
  (a Play listing or the app's own manifest) was fetched for them; collect them from Play listing URLs
  (`play.google.com/store/apps/details?id=...`) or `adb shell pm list packages` on a device.
