---
status: accepted
---
# Block Sites with a local VPN, not the Accessibility Service

Site blocking filters DNS and SNI through an on-device `VpnService`. SPEC-v2 removed the Accessibility Service so the app only knows which app is in front and never reads screen content (and stays Play-compatible); reading the browser URL bar would undo that and break whenever a browser changes its UI. The VPN works in every browser and sees only domains.

## Considered Options

- **Accessibility, read the URL bar:** exact in named browsers and keeps the overlay, but reads screen content, risks Play rejection, and breaks per browser.
- **Block the browser app only:** already works, but has no site granularity.

## Consequences

- Android shows a persistent VPN key icon, and no other VPN can run at the same time.
- Chrome Secure DNS and system Private DNS can bypass the filter; setup warns about them.
- The VPN cannot draw over a page. A hit fails the connection and the block screen is raised over the foreground app.
- Paths and keywords are invisible (HTTPS), so a Site is a whole domain.
- Time on a Site is not measurable, so Sites have no Stays, Nudges or time-based Limits.
- Needs a Play VpnService declaration and a Data safety update.
