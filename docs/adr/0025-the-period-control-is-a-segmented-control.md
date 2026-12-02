---
status: accepted (partly supersedes ADR-0021: the control is no longer one dropdown)
---

# The Period control is a segmented control

The page header of Analytics and Categories per interval is now one sticky row: the page's title with the Period's dates beside it in small `muted` text, and on the right a segmented control of the five common Period presets as links (30D, 90D, YTD, 12M, All), then More, a dropdown of every other preset. The chosen preset's segment is the current one; when it is one of More's, More names it ("Since 2025"). The subtitle and the "Period" label are gone, and the dates no longer repeat the preset's name. The user wanted a minimalist header. The choice was made by prototyping three headers on the real page (one line with a quiet dropdown, the title as a sentence whose last words are the selector, and this one); this one won for changing the Period in one click while staying sticky.

## Considered Options

- **One line, a quiet text dropdown on the right.** Rejected: the dates showed only on hover, and every change took two clicks.
- **The title as the selector ("Analytics over the last 12 months ▾").** Rejected: not sticky, so changing the Period meant scrolling back up.

## Consequences

- Which presets are one tap away, and their short names, live in the Period module (`QUICK_PERIOD_PRESETS`, `presetShortLabel`); the rest follow under More in the presets' order. Each segment's accessible name starts with its short name, then gives the full one ("30D, Last 30 days").
- The common presets work without JavaScript again, as plain links carrying the Cards' pins; More still needs it, as ADR-0021 says of the dropdown.
- The segmented look is a primitive (`SEGMENTED_CONTROL_CLASS`, `SEGMENT_CLASS` in `surface.ts`).
