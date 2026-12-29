---
status: accepted
---

# A Period change shows itself pending, and the Period has keys

> **Changed since:** the quick presets are now YTD, 12M, 24M, 36M and All (ADR-0025), so the keys 1 to 5 pick those, in that order.

The Analytics critique found that picking a Period gave no sign anything was happening: on a slow connection the old segment stayed chosen and the old figures and dates stayed up for two seconds or more. It also found no keyboard way to the Periods on a page read every week, no way from the Unclassified row to classifying it, and no way to set every pinned Card back at once.

- **Picking a Period navigates in a transition** (`PeriodPendingProvider`, `src/app/analytics/period-pending.tsx`): the picked segment shows as chosen at once (and `aria-busy`), and the page's body (`PeriodPendingRegion`) dims to half and is `aria-busy` until the new Period's page arrives; the old figures stay readable meanwhile rather than turning into placeholders. Analytics and Categories per interval hold it; elsewhere (the Ledger) the shared Period control's segments stay plain links. A click with a key that asks for a new tab is left to the browser.
- **The keys 1 to 5 pick the quick presets** (30D, 90D, YTD, 12M, All), in the order they stand, where the page holds the pending state: never with a modifier held, never while typing in a field (`quickPresetForKey`, sharing `isPlainKeyPress` with the lists' j and k). Each segment names its key in its title ("Last 90 days (2)") and `aria-keyshortcuts`.
- **The Profit and loss's Unclassified row offers to classify**: under its label, "3 Transactions to classify →" opens the Unclassified page. The count is the Period's, its amount still opens the Period's Unclassified Transactions.
- **The pinned Cards' note sets every one back**: "1 Card keeps its own Period when this one changes. Unpin it" ("Unpin all" for several) reads the page over the same Period with no pins.

## Considered Options

- **Placeholders while the new Period loads.** Rejected: the page would blank and jump; the old figures, dimmed, keep the reader's place and say they are about to change.
- **`[` and `]` to step through the presets.** Rejected: five direct keys reach any quick preset in one press, and digits read as positions in a row of five.

## Consequences

- A Card Period's change still navigates as a plain form submission, without the pending state: it reads one Card again, and its own chip changes at once.
