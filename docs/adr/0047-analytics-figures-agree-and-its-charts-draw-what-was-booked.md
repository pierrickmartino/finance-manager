---
status: accepted
---

# Analytics' figures agree with each other, and its charts draw what was booked

An Analytics critique cross-checked the page's figures against each other, as its reader does. Over All time the ring said "Spent CHF 101'502" beside an Expense of CHF 106'958, because one Unclassified salary was netted against spending. "Best month: May" stood only because May's rent was still Unclassified. A household that overspent was told it "kept 20% of what came in". Net worth showed CHF 325 of change beside a statement saying CHF 20'688. The Income vs. expense curve passed beside its own values.

- **"Spent" has one meaning** (GLOSSARY): Expense plus the money out still Unclassified, in Spending by Category and in the spending insight. Unclassified money in is stated under the ring and never netted. The reporting engine gains one filter for it, `unclassifiedDirection`, so each figure's Drill-down still adds up to it.
- **A ranked Interval says what it leaves out**: Best and Weakest name the Unclassified money their Profit does not count.
- **The insight states, it does not judge**: its headline names the month ("Spending in Nov 2026"), its average says which months it covers, and overspending reads "you spent 20% more than came in".
- **Net worth's change over the Period comes first**, then its change since the last Interval ended.
- **Income vs. expense runs straight through every day.** This supersedes ADR-0020's smooth areas; the rest of ADR-0020 stands. Round values are ruled across the plot, and the EUR FX rate's line names its high and low.
- **Profit per interval keeps the statement's row order** whatever the Period, and a Profit or Net cash flow below zero is shaded in `negative` rather than the ramp.
- **The Key figures lead.** Profit's headline steps down under them (it stood at 60px). Rows of zeros are left out: Capital, and Other balance changes when nothing is compared.
- **The statement explains itself**: an operator before each row, a line for each row whose name does not say what it holds, and the FX effect split by Account. This is the split ADR-0041 left for later.
- **A change is written "CHF +325", as ADR-0044 has it**, on Analytics and in the Critique prompt too. This supersedes ADR-0033's "+CHF 325".
- **A % is left out where it says nothing**: when the sign flips, or past 1000%.
- **Under a month, a flow draws no sparkline**: its only two Intervals are partial and of different lengths, so the line rose or fell for that alone.
- **Stale FX rates are said under Net worth**, which they convert. The EUR FX rate Card says it as a quiet line.
- **The page has three columns from `xl`, not `lg`**, and the EUR FX rate Card spans the page's width, its figures beside its line.
- **The large ring's list carries amounts.** This supersedes the option ADR-0036 left out.
- **The Critique prompt's button is written in words**; a share icon named the wrong action.

## Considered Options

- **Leave Unclassified out of "Spent" everywhere.** Rejected: a month with an Unclassified rent would read as a cheap one, the mistake this fixes.
- **A median in place of the insight's average.** Rejected: its Drill-down works the average out from the months it lists, and could not show a median the same way.
- **Colour every negative cell of Profit per interval.** Rejected: Expense is booked negative by nature, and coral on every visit stops meaning anything.
- **Draw a balance below zero in `negative` on Account balances.** Dropped: ADR-0044's reason holds there too.

## Consequences

- Unclassified on the Profit and loss opens a Drill-down in CHF that leads back to Analytics, not the Transactions list. Classifying is still one link away, on the row.
- The Accounts opened from Analytics carry its Period and pins in their URL, and link back.
- `src/lib/reporting/flow-knots.ts` is gone.
