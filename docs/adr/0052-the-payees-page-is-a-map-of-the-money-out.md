---
status: accepted
---

# The Payees page is a map of the money out

The Payees page was a list beside the open Payee. The list gave each Payee's total, but every row had the same height, so nothing showed that a few Payees take most of the money. We decided that the page is a map: a tile per Payee, as large as its money out over the Period, with its Intervals as bars along its foot. A tile grows into the Payee's detail, with every edit, in the map's place. No Payee is open at first, as the map is an answer by itself.

A tile too small to show a name is worth nothing, so the smallest Payees are one tile together, "N smaller Payees", which grows into a map of its own at its own scale. How many that is depends on the screen. That tile alone may be larger than its money out, so it can always be read and picked.

## Considered Options

Three prototypes were compared on the real page (commit `dd76295`).

- **A ranking replayed over the Intervals.** Not chosen: it says when the order changed, not where the money went. Payees with money in have no place in it.
- **A wheel turning through the Payees, one shown at a time.** Not chosen: it shows the fewest Payees at once, and its faded rows are hard to read.
- **Keeping the list beside the map.** Rejected: both would name every Payee.

ADR-0051 rejected such a map for Categories, as small Categories lose their names and money in has no place. Payees differ: there are many more of them, and what matters is which few dominate. The two objections are met by the zoom and by naming the others under the map.

## Consequences

- The map has no order to choose, so `?sort=` is gone from the page; a link that carries it still works. A Payee is found by name with the filter, which acts as it is typed.
- Payees with money in, a net of zero or nothing in the Period have no tile. They are named under the map.
- Going from one Payee to another passes by the map.
- The tile and the detail share their motion with the `motion` library's shared layout, as an Account's tiles do (ADR-0050). Under reduced motion nothing moves.
