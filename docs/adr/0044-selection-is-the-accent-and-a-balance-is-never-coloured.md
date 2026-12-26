---
status: accepted (amended by ADR-0059: a Transaction's money in carries a plus too)
---

# A selected list row is the accent, and a balance is never coloured

The Accounts critique found the selected row of a master list drawn as a solid near-white `ink` fill: the brightest block on the page, brighter than Net worth, against the design principle that one accent marks what is selected, and unlike the sidebar, whose current link is `accent-tint`. The amber Mismatch badge on that white fill also read badly. It also found one page writing a negative amount three ways (a coral Net worth, uncoloured liability rows, and a change column with the sign before the currency code), and Net worth in coral on every visit for a household whose mortgage makes it negative by design.

- **The selected row of a master list is `accent-tint` under `ink` text** (`LIST_ITEM_CLASS.selected`, `src/components/surface.ts`), as the sidebar's current link is. Quiet text in it stays `muted` (`LIST_ITEM_QUIET_CLASS`), which reads on `accent-tint` (`design-tokens.test.ts`), so the 70% opacity step is gone. Categories, Rules, Tags, Payees, Banks and Accounts all draw it; Rules and Tags, which wrote the old fill by hand, now take the primitive.
- **No bar down one side of the row.** The tint alone marks it, as the craft floor rules out a one-sided border.
- **A balance is stated, never coloured.** Net worth, a Bank's total and an Account's balance stay `ink` at any sign, a loan's included, on Accounts and in Analytics' Key figures. Colour is left for what moves: a change is `positive` or `negative` by its direction, and a flow below zero (Net cash flow) is `negative`.
- **A signed amount is written one way**: the currency code, then the number with its sign, a hyphen-minus for a negative and a plus for a rise in a change ("CHF -250.00", "CHF +250.00"), as `fmt.amount` writes a negative.

## Considered Options

- **Keep the `ink` fill and only quiet the badge on it.** Rejected: the fill itself is the problem. It outranks the page's figure, and `on-ink` text needs its own quiet step (70% opacity) that no other surface uses.
- **An accent edge beside the tint.** Rejected: a one-sided bar is a pattern the design floor rules out, and the tint already reads as selected next to the sidebar.
- **Colour a liability's balance `negative`.** Rejected: a mortgage or a credit card balance is expected, not bad news, and colour that fires on every visit stops meaning anything.

## Consequences

- `on-ink` now serves only the segmented control's "on" segment (`SEGMENT_CLASS.on`), whose solid fill picks one of a few choices rather than a row from a list; that control is left as it is.
- A selected row and a highlighted row (the Transactions list's ticked rows) share `accent-tint`. They never appear in one list.
- `docs/design-system.md` describes the row, the quiet text and signed amounts accordingly.
