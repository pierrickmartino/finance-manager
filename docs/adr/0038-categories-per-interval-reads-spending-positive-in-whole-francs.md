---
status: accepted
---

# Categories per interval reads spending positive, in whole francs, its currency once

The Categories per interval critique (issue #405, F7–F11) found the page writing its figures several ways. Expense was CHF -56'050 here and CHF 56'050 on the Profit and loss. The type headings showed cents, the Totals beneath them whole francs and the cells thousands ("7.9k" for CHF 7'850). "CHF" came about fifty times, and an empty figure was drawn three different ways. ADR-0033 decided that spending reads positive wherever a figure is only spending, but kept a table that mixes money in and out signed as booked. This page mixes them, but each section holds one kind.

- **Expense reads positive, and so does Unclassified's Money out**, as the Profit and loss's Expense does. Each of them is only spending, so ADR-0033's rule applies section by section. A refund among them reads negative. Income and Capital keep their sign as booked (Capital mixes both ways). The sign is turned when the table is drawn (`spendingPositive`, `src/lib/reporting/heatmap.ts`); every Drill-down still lists, and sums, what was booked.
- **Whole francs everywhere, in one unit for the whole table**: exact whole francs until some figure reaches CHF 100'000, then thousands for every cell, so a column never mixes "850" with "7.9k". Cents stay in tooltips and accessible names.
- **The currency said once**: "in CHF" in the table's corner. Every figure's accessible name keeps it, because a screen reader meets cells one at a time.
- **Figures right-aligned**, heads over them, so magnitudes line up.
- **One mark for "nothing"**: a muted dash, named "Nothing booked".

## Considered Options

- **Every amount in the app read positive with a direction word.** Rejected: ADR-0033 keeps the formatter's signed convention app-wide.
- **Keep thousands in the cells, one decimal everywhere.** Rejected: CHF 7'850 shown as 7.9k loses a figure a reader compares month to month. Whole francs fit the cells at every width the page allows, scrolling as before on a phone.
- **Leave this page signed as booked, as Profit per interval is.** Rejected: there the rows net money in against money out. Here each section is one kind, and the same Expense figure would read two ways across Analytics.

## Consequences

- The deviation shading (ADR-0037) is unchanged: it compares each cell with its own row's average, whichever sign the row reads in.
- Profit per interval, a Card on Analytics, keeps its compact cells and its signs. It gains right-aligned figures and the same dash.
