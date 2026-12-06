---
status: accepted (supersedes ADR-0022's Income and expense per interval Card, and the Net cash flow Card; amends the Profit and loss headline)
---

# Analytics' Per interval group reads as two Cards, and Profit and loss leads with Profit

A design critique of Analytics found it saying the same thing too many times. Net cash flow stood four times on one screen: the Key figure, the Profit and loss headline, the statement's foot row and its own Card. Four Cards in the Per interval group drew the same Income, Expense and Profit series: Income vs. expense as running totals, Income and expense per interval as grouped bars, Net cash flow as six bars, and Profit per interval as a table. Squeezed into a third of the page each, the grouped bars cut their labels to "D..", the table scrolled sideways, and the Net cash flow Card headlined a best month it did not draw and ranked a six-day-old month as the weakest.

- **Two Cards stay in Per interval: Income vs. expense and Profit per interval.** Income vs. expense is the only view of the Period day by day; Profit per interval is the only one with every figure per Interval as a number, each opening its Drill-down. Income and expense per interval and Net cash flow are removed, with their services, marks and pins.
- **Each is the spine's full width, one above the other**, so the table no longer scrolls inside a third of the page. Balances and categories keeps its pair.
- **What the removed Cards said that the table didn't moves under it**: Profit read across the complete Intervals, the best and the weakest (each opening its cell's Drill-down) and their average (`intervalFacts`, `src/lib/reporting/interval-facts.ts`). A partial Interval, cut short at the Period's start or still running, is never ranked or averaged; a complete one with nothing booked counts as zero. The words follow the grain: "Best quarter", "Quarterly average".
- **Profit and loss leads with Profit**, the statement's own subject. Net cash flow already opens the page as a Key figure, and the statement's double-ruled foot row still closes on it.
- **A former `net-cash-flow` or `income-and-expense-per-interval` pin is dropped** like any unknown parameter, as a former `categories-per-interval` pin is (ADR-0018): an old link opens Analytics with its other pins.

## Considered Options

- **Keep Income vs. expense and the grouped bars, remove the table and Net cash flow.** Rejected: exact per-Interval figures would only show on hover or behind a Drill-down, and the owner reconciles figures.
- **Merge the three per-Interval Cards into one with an Income / Expense / Net switch.** Rejected: it adds a control to learn on every visit, to save space the page doesn't lack.
- **Use the freed space for a new Card (Categories against the Comparison period).** Deferred: this change only removes; a new Card is its own decision.

## Consequences

- Analytics has four Cards, six pinnable sections become four: `income-vs-expense`, `spending-by-category`, `profit-and-loss`, `profit-per-interval`.
- No Card draws a lead figure any more, and nothing draws grouped bars or trend bars: `grouped-bars.tsx`, `MonthBars`, `bg-hatch`, `RAMP_FILLS.trendBar` and `CARD_LEAD_SIZE_CLASS` are gone. A Card that needs one again brings it back with its own decision.
