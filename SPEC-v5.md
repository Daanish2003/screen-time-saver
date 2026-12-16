# Stillquest: SPEC v5 addendum

Amends [SPEC.md](SPEC.md) to [SPEC-v4.md](SPEC-v4.md). Where this disagrees with them, **this wins**. Vocabulary stays in [GLOSSARY.md](GLOSSARY.md) (added: **Site**; changed: **Block**, **Block screen**, **Urge**, **Reset program**). The mechanism choice is recorded in [ADR 0001](docs/adr/0001-local-vpn-for-site-blocking.md).

## 1. Goal

Block websites as well as apps, with the same rules, block screen and Urge log, without reading screen content.

**Non-goals:** path or keyword blocking, time-based Limits on Sites, browsing history, screen-content reading, an Accessibility Service.

## 2. Model

- A **Block** targets either an app or a **Site**: a domain plus all its subdomains (`reddit.com` covers `old.reddit.com`). No wildcards, paths or keywords. The add-Site screen says "a Site is a whole domain".
- Sites sit in the Blocklist, in **Groups** (which may mix apps and Sites) and in **Reset programs**.
- Rules that apply to Sites: always-block, **Schedules**, **Focus Sessions**, **Beast Mode**, **Habit gates**, **Passes**.
- Rules that do not: **Daily Limit**, **Open Limit**. Sites are count-only: Block events, Urges and Passes show in Insights; no **Stay**, **Nudge** or time totals.
- Adding Sites: type or paste a domain, or pick a preset Group (adult, social, news). Visited domains are never logged.

## 3. Detection and enforcement

- A local `VpnService` filters DNS and SNI. Exempt apps' traffic is routed outside the filter. **Payment mode** suspends Site blocking like it suspends app Blocks.
- A hit fails the connection. Only when the app in front requested the blocked Site does the block screen appear over it and a Block event get written. Background requests are dropped silently, with no screen and no event.
- The block screen is unchanged: delay, intent prompt, Pass (5 min, max 3 per Site per day, never in a Focus Session or Beast Mode), "Go back" as default.
- A Site Pass ends at 5 minutes, but nothing re-checks the app in front at that moment (a Site is not a package). The next DNS lookup of the Site after expiry is failed and raises the block screen; pages already loaded, open connections and cached lookups may keep working until then. Known limit of DNS-level blocking.
- A Pass used on a Site counts as a slip in a Reset program, like a Pass on an app.

## 4. Urge log

The Site block screen shows "Log this urge" beside "Go back" (Go back stays primary) and opens the same 60-second flow. The Urge stores the domain where it stores the app today (`urge.tsx` takes `?site=` beside `?pkg=`). Insights shows Urges by app or Site; Reset programs and Identity votes count them identically.

## 5. Tamper and bypass

- VPN off is treated like service-off: the **Heartbeat** records it, Insights shows an **Unprotected gap**, and the existing Blocking-off notification fires.
- Setup warns if Private DNS or Chrome Secure DNS is on.
- In Beast Mode, request the system always-on VPN and "block connections without VPN" setting.

## 6. Distribution

Add a VpnService declaration and update the Data safety form (all data stays on device) and the privacy policy. The user sees the VPN consent dialog and a key icon in the status bar; onboarding explains both in plain words. Only one VPN can be active, so a user running another VPN must choose.

## 7. Tests

JVM tests: domain and subdomain matching, Group mixing, Exempt-app bypass, Payment mode, background hit dropped, Pass limits on Sites. Add to the device checklist: block a Site in Chrome and Firefox, Pass expiry, Log urge from a Site, VPN off then Unprotected gap, Private DNS warning, reboot restart, another VPN running.
