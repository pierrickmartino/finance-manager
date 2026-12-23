---
status: accepted
---

# The Tags page is a timeline

The Tags page was a list of Tags beside the open one's detail. The list gave each Tag's total, but not when it was. Most Tags are events or projects (a trip, a renovation), so when they happened, and what they overlapped, is the first thing to know about them. We decided that the page is a timeline: every Tag a lane on one axis of months, its net in each month a bar, its Tag total at the end. Pointing along the lanes, or moving the slider on the axis, reads one month across every Tag. A Tag unfolds under its own lane into its detail, with every edit. No Tag is open at first, as the timeline is an answer by itself, and the lanes start with the Tag last booked.

Each lane is drawn on its own scale. On a shared one, a renovation would flatten every trip to a line; the totals beside the lanes compare sizes.

## Considered Options

Three prototypes were compared on the real page (commit `5bdf284`).

- **A reel of names driving one readout.** Rejected: it shows one Tag at a time, as the list and its detail did.
- **Tags side by side, their Categories lined up.** Rejected as the way in: it answers how one trip compares with another, which only some Tags invite. It could still open from the timeline.
- **Keeping the list beside the timeline.** Rejected: both would name every Tag.

## Consequences

- Tag totals are read by month whatever the Period's length, unlike the Payees' and Categories' totals. An open Tag's own trend still follows the length rule.
- The axis covers every Tag's months, whatever the filter shows, so filtering moves nothing along it.
- A short Period says little on a timeline. Its months keep the width they have over a year, so a few bars stand at the left of the track.
- The page's default order is no longer A–Z, so `?sort=name` now names it in the URL.
- Filtering closes the open Tag, whose lane would otherwise stay whatever the filter.
