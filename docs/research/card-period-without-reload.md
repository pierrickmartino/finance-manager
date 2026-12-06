# Changing one Card's Period without reading the whole page again

Status: investigation, 2026-12-06. Nothing here is built yet.

## What a pick does today

A Card Period (GLOSSARY: Card Period, ADR-0018) is a GET form (`src/app/analytics/card-period.tsx`)
that sends `/analytics` with every pin. `next/form` makes this a client navigation, so the browser
doesn't reload. On the server, though, `AnalyticsPage` runs again, and `loadAnalytics` starts all
ten sections again, nine of them unchanged.

A router navigation is a transition. React keeps sections that are already showing until their new
content is ready, so no placeholders flash. The cost is that the pick only lands once the slowest
section is back, not when its own Card is.

The time a pick takes was not measured: this machine has no reachable database. Measure it first
(the server timing of `loadAnalytics` with one pin changed, on real data). If a pick is fast, the
cheap option below is enough.

## The constraint any option must keep

The page's URL state is threaded through everything the server renders:

- every Drill-down link in every Card carries the page's Period and **all** its pins in its
  `origin` (`src/lib/reporting/drill-origin.ts`), so "Back to Analytics" restores them;
- the Period control's links and hidden fields carry every pin (`period-control.tsx`);
- every other Card's Period form carries every other pin (`pageWithoutThisPin`).

If one Card were updated on its own, all of these would still name the old pins. One click on a
Drill-down and back would then quietly drop the new pin. Any per-Card update has to fix that first.

## Options

1. **Local pending state only (cheap).** Keep the navigation, wrap it in `useTransition`, and dim
   only the picked Card (with `aria-busy`) until the page commits. Server work is unchanged, but the
   wait is clearly tied to the Card that was picked. Small and safe, with no change to the URL contract.
2. **One Card read by a server function, URL updated in place.** A server function reads one
   section over its reading and returns the rendered Card (React Server Functions can return
   elements). The client swaps it in and calls `history.replaceState`, which Next.js syncs with
   `useSearchParams` without a server round-trip. Only that section's query runs. The cost is the
   constraint above: the Drill-down `origin`, the Period control and the other Cards' forms would
   have to read the pins on the client (`useSearchParams`) instead of being rendered with them.
   That touches every Card's links and ADR-0018's "pins live in the URL" wiring.
3. **Cache each section by its reading.** Keep the navigation, and serve unchanged sections from a
   cache keyed on their reading, so only the changed Card computes. This needs Next.js's cache
   (`'use cache'` / Cache Components) and every write path (imports, classification, Transfers,
   FX fetches) to invalidate it. A missed invalidation shows stale figures, which is the worst
   failure for this app.

## Recommendation

Measure first. Do **option 1** now: it's an afternoon and improves how a pick feels. Move to
**option 2** only if measurement shows picks are slow enough to matter. Plan it as its own change,
with an ADR amending ADR-0018, because it moves the pins from server-rendered links to client
state. Avoid option 3 while writes are this varied.
