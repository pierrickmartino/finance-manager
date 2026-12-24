---
status: accepted (amends ADR-0016's "no change when the Account data doesn't reach back", for flows; its dates in words superseded by ADR-0056: they are written as Settings asks)
---

# Flows are compared only over a Comparison period the Transactions cover

A figure had a change whenever any Account's data reached back to its Comparison period's start: its opening date, or its first Transaction. An Account opened with a balance in June 2024 and first imported in July 2025 passed that test for a Comparison period starting December 2024, so Last 12 months compared a full year of Income with five months of it and read "+140%". A careful reader knows that number is wrong, and stops trusting the ones beside it. Under All time, the change line vanished with nothing said.

- **A flow's change (Net cash flow, and every Profit and loss row) needs Transactions over at least nine tenths of the Comparison period** (`MIN_FLOWS_COVERAGE`, `src/server/services/analytics/key-figure-change.ts`): the first Transaction falls no later than its first tenth. A few days' gap at its start, an Account's first statement beginning on the 4th, still compares; five months missing of twelve does not.
- **Where a flow has no change for that reason, it says so where the change line would stand**, in `muted`: "Not compared: Transactions start 1 Jul 2025", on the Net cash flow Key figure and under the Profit and loss headline (`flowsComparisonNote`). All time, which has nothing before it, says the same.
- **Net worth keeps its rule**: it compares balances, and an opening balance is a balance, so the Account data reaching back is enough.
- **A URL's `period` that names no preset still reads as Last 12 months, and the header now says so** in `warning`: "Unknown Period “30d”: showing Last 12 months" (`unknownPeriod`, `src/lib/analytics/period.ts`), on Analytics and Categories per interval. A mistyped or outdated shared link is no longer read as the Period it meant.
- **A heatmap's month that comes twice in its columns carries its year** ("Dec ’25" … "Dec ’26"): Last 12 months starting after the 1st spans 13 months, and both its ends were "Dec*".

## Considered Options

- **Clamp the Comparison period to the first Transaction and mark it partial** ("vs 1 Jul – 6 Dec 2025, partial"). Rejected: five months against twelve is still not a like-for-like comparison, and the % would still mislead; a partial comparison invites exactly the reading this decision removes.
- **Keep the change, mute only its %.** Rejected: the amount compared is as wrong as the %.
- **Require the first Transaction on or before the Comparison period's start.** Rejected: an Account whose first statement starts on the 3rd would never compare with the month it was opened in.

## Consequences

- A household whose records start partway into a year sees no change lines on flows until a full Comparison period of Transactions exists, and is told why.
- The Profit and loss's comparison columns disappear with the change, as they did when the data didn't reach back at all.
