---
status: accepted
---

# The Categories page leads with where the money went

The Categories page was a list of groups beside the open group's detail. The list gave each group's total, but not its weight in the whole, nor whether the money in covered it. We decided that the page leads with the Category flow: the Period's money in, by Income Category, running to the groups it went to and to what is left over. A group unfolds into its Categories in place, and its detail, with every edit, opens under the flow. No group is open at first, as the flow is an answer by itself.

A node stands on the side its net falls on, so money in less money out is always what is left over. The flow counts classified Transactions only, and says so.

## Considered Options

Three prototypes were compared on the real page (commit `58a4e53`).

- **A playhead over the Intervals, the ranking following it.** Rejected: it says when a Category was unusual, which Categories per interval already shows, and not where the money went.
- **A map sized by amount, zooming into a group.** Rejected: small Categories lose their names, and money in has no place in it.
- **Keeping the list beside the flow.** Rejected: both would name every group, and the detail would be left the narrowest column.

## Consequences

- A group's sparkline is gone from the way in; its bars by Interval are in its detail, one click away.
- Groups are drawn by size, not in their own order. That order still rules the pickers and Categories per interval.
- What is left over is neither Profit, which leaves Capital out, nor Net cash flow, which counts what is Unclassified, so it can differ from both.
- A group with nothing to draw is only a name under the flow.
