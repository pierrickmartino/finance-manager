---
status: accepted
---

# The Rules page is a flow into what Rules set

The Rules page listed Rules in collapsed groups beside the picked one, which spells out one Rule well but hides the whole: which Rules do most of the work, which Categories rest on a single Rule, and which Rules match nothing. We decided that the page draws every Rule flowing into the Category it sets, or the Payee, by a ribbon as thick as the Transactions it matches now. The detail pane stays beside it with everything to do with a Rule.

Category is now the default, since several Rules usually share one, while most Payees have a single Rule. No Rule is picked until the reader picks one, so the page opens on the whole.

This supersedes the part of ADR-0012 that glides a moved Rule with a view transition. The rows, ribbons and targets now glide together with the `motion` library, as on the Recurring payments page (ADR-0050), and also when the grouping or the filter changes.

## Considered Options

Three prototypes were compared on the real page (commit `59af858`).

- **One sortable list in run order, saying how many Transactions each Rule decides, and what a move would change.** Not chosen: it answers which Rule wins, not where Transactions go.
- **A test bench where one Transaction falls through the Rules.** Not chosen: it explains one Transaction at a time and gives no view of the Rules together.

## Consequences

- A ribbon counts what a Rule matches, not what it decides: a Rule always overruled by earlier ones still draws a thick ribbon.
- The run order is read from the row's number, no longer from its place on the page, except among the Rules of one Category or Payee.
- Tags have no flow of their own. A Rule that only adds Tags flows into "No Category" and "No Payee".
- Links that carried `?group=category` still work; without `?group=` the page now groups by Category.
