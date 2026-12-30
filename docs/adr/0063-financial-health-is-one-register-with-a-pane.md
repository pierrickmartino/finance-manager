---
status: accepted
---

# Financial health is one register with a pane

Financial health was read down a long page: a row of key indicators, the Financial insights, then six tables of the same shape, each over its drawings. It took about six screens for some thirty figures, repeated six of them, left half of its Change column to "Not compared", and told an insight far from the figure it rests on.

It is now one table of every Financial indicator, grouped by dimension, with the open one worked out in a pane beside it. The insights are told on the rows they rest on.

- **One row is always open** where there is room for the pane: at first the one telling the most important insight, so the page still opens on what matters most. On a narrow screen rows open under themselves instead, and start closed.
- **Every insight is on a row.** One that rests on several indicators marks each of them. A cause is still told inside its result (ADR-0062), and its own indicator's row says what it is part of. An insight that rests on no indicator has a row of its own: silence is never good news.
- **The key indicators are gone**, and with them the notion that one figure stands for its dimension.
- **The drawings are in the pane**, with the indicators of their dimension.
- **Data in doubt is told once, by what to fix.** One Account out of date leaves most figures Partial. A folded line over the register counts what is in doubt, and opens on a line per Account, Mortgage, Real Estate, Life policy, Pension asset or FX rate problem, with how many indicators it affects and where it is fixed. An open row says its Data confidence with a figure's own reasons, and Unclassified money, whose amount depends on its dates, but never the data in doubt: told on each row as well, even folded, it was only noise.

## Considered Options

Three layouts were tried on the real page with `?variant=` (the branch `prototype/financial-health`).

- **Findings first**, each beside bars of before and now, the figures in an appendix. Rejected: it is thin when few rules fire, and puts most figures a click away.
- **Two beams**, Income split into Expense and Profit, then gross assets into debt and Net worth, with the indicators hung under each part. Rejected: the longest of the three, with columns of uneven length.

## Consequences

- The insights are no longer read as one ordered list. The filter "With a Financial insight" brings their rows together, in the dimensions' order rather than theirs.
- The list over the register holds only what casts doubt on an indicator or a Financial insight of the page: the Accounts page stays the place for all the Completeness check finds. It says "has Gaps" with no dates, as each figure's own dates touch different ones.
- The Critique prompt numbers the same reasons (ADR-0040). The page uses no numbers: a reader would have to look each one up.
- Which row is open is not in the URL: coming back from a Drill-down opens the page on its first choice again.
