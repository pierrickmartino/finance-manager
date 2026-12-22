---
status: accepted
---

# Recurring payments can be left out to see the year without them

The Recurring payments page listed each yearly cost and their total, which says what is spent but not what a decision would change. We decided that the page leads with the total, held in view beside the list, and that each payment has a switch leaving it out of that total. The result is a what-if: it lives in the page only, is never saved, says so, and is gone on reload. Dismissing stays the separate, saved act of saying "this is not a Recurring payment".

The page is also the first to use the `motion` library: digits roll, shares close up and rows glide to their new order, because each of those movements shows what a switch or a new order changed. Under reduced motion nothing moves.

## Considered Options

Three prototypes were compared on the real page.

- **A 12-month axis of expected charges.** Rejected: it answers when money leaves, not what could be cut.
- **A treemap of yearly cost.** Rejected: one large payment, such as rent, takes half the surface and the small ones lose their names.
- **Saving what is left out.** Rejected: it would be a plan, and the app records and analyses but does not budget.

## Consequences

- A row opens in place to its latest charges, so the way to its Drill-down and Dismiss are one click further away.
- A payment with no FX rate has no yearly cost, so it has no switch.
- The total is summed in the browser from the rows' yearly costs. The service's own total stays for its other callers and must keep agreeing with it.
