---
status: accepted
---

# Logos are fetched from each site by the app, never through a favicon service

A Bank's or Payee's logo used to be loaded by the viewer's browser from Google's public favicon service, so Google learned the household's whole list of Banks and Payees (insurers, landlord, subscriptions) every time a page with logos was shown. In a self-hosted finance app that list is the sensitive part, so no aggregator may learn it. Instead the app's server fetches each site's own icon from that site, keeps it in Postgres, and serves it from the app's own origin. A site still sees one anonymous fetch of its icon from the server, which tells it almost nothing. When an icon can't be had, the monogram is shown: it is a correct result, not a degraded one, so anything doubtful fails closed to it. A Content-Security-Policy limits images to the app's own origin, so a third-party image host can't quietly come back.

## Considered Options

- **Keep Google's favicon service.** Rejected: one aggregator learns the full list, tied to the viewer's browser.
- **A server-side cache in front of Google's service only.** It would rule out SSRF (the server only ever contacts one fixed host), but Google would still learn the full list, once. Rejected for the same reason.
- **Logos uploaded by hand per Bank and Payee.** No outbound fetch at all, but a chore for dozens of Payees. Left out; it can come later as an override.

## Consequences

- The server now makes outbound requests to hosts the user typed, so the fetch is guarded against SSRF: the host must be a valid public host name, every address it resolves to (on every redirect hop) must be public, redirects, time and size are limited, and only an image is kept.
- The icon is looked for in the site's homepage (`apple-touch-icon`, then `icon` links), then at `/favicon.ico`; it is fetched the first time a logo is asked for, refreshed after about 30 days, and a failure is remembered for about 7 days.
- A logo is fetched and kept only for a website some Bank or Payee has, so a request can't make the server contact an arbitrary site, and a fetch that finishes after its website was dropped doesn't bring the logo back.
