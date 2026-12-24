---
status: accepted (amends ADR-0032 and ADR-0033 on dates, and ADR-0050's tiles on where the Period stands)
---

# Every page shares one frame

Each page had been redesigned on its own, and each had settled the same questions differently: where the Period and the main action stand, how large its figure is, whether a total shows cents, whether "Money out" carries a minus, how a date is written, what a link looks like, how a table is laid out. Each answer was reasonable; together they made the reader learn every page again. We decided that a page is free in what it draws and not in what surrounds it. The map, the skyline, the flow, the timeline and the cross-section stay (ADR-0050 to ADR-0054). The header, the figures, the toolbar, the tables, the links, the notices and the way items are created are the same everywhere, drawn by shared components.

The rules are in `docs/design-system.md`. The ones that settle a real choice:

- **The Period stands in the page header**, left of the main action, on every page read over one. On an Account it stands above the tabs and shows on the Ledger tab only.
- **One size for a page's figure**, 30px and 20px on a phone. Mortgages and Recurring payments give up their larger one: their drawings already carry the page.
- **Totals in whole units, their cents in the tooltip**, everywhere and no longer in Analytics alone (ADR-0033, ADR-0038). One balance and one Transaction keep their cents, as they are checked against a statement.
- **A label that says which way the money goes carries no minus.** A net keeps its sign.
- **A full date is written as Settings asks**, never in words. The change lines and notes of Analytics follow (ADR-0032 wrote "1 Jul 2025", ADR-0033 "vs 30 Nov").
- **If it changes something it is a button; if it goes elsewhere it is a link**, and no link is blue, as the accent marks what is selected (ADR-0044).
- **A Category or a Payee is a neutral badge.** Green says a goal is met or money came in.

## Considered Options

- **Write the rules down and leave each page to follow them.** Rejected: the rules were written down, in a document of 98 KB, and the pages still drifted. A component leaves nothing to follow.
- **One layout for every page, the drawings included.** Rejected: each drawing answers a question of its own, and each was chosen from prototypes.
- **Keep cents on every total.** Rejected: they widen every figure, and a total is rarely read to the cent. They are a hover away.

## Consequences

- ESLint refuses what a page may not write by hand (a bare table or `h1`, an underline, a status tint, a size of its own), and one end-to-end spec per rule checks real pages. An exception is a line in `eslint.config.mjs`, where it can be seen.
- The design document is split: the guide holds what every page needs; the foundations, primitives, charts and page notes are read when needed.
- A tooltip is out of reach on a touch screen, so a total's cents are not read there. The balances and Transactions behind the total show theirs.
- Skeletons cover the pages of the Pages menu only: one above an item's page would be sent before the item is looked up, and an unknown item could no longer answer 404. The Transactions list has none, as a Transaction's header morphs back into its row (ADR-0012).
