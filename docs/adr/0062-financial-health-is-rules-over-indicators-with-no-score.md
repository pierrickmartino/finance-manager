---
status: accepted (amends ADR-0040: the Critique prompt also carries Financial health)
---

# Financial health is fixed rules over indicators, with no score

Analytics says what happened; Financial health says what it means. It works out Financial indicators from the current data and runs fixed rules over them, each giving at most one Financial insight with the figures and the condition behind it. Nothing is stored, and no figure sums the household up.

- **No overall score**, for the household or for its Data confidence. Each indicator says on its own whether it is Complete, Partial or Unavailable, and why.
- **Insights are put in order one criterion at a time**: assessment (to watch, neutral, positive), then a severity fixed per rule, then Data confidence, then the CHF at stake, then the rule's number. The criteria are never combined into one number.
- **A cause is told inside its result.** A large change in Income or Expense is part of an operating deficit's or a falling Profit rate's insight, not one of its own.
- **Nothing is annualised.** What needs a year reads one, whatever the page's Period, and says so: Rate headroom and the Mortgage interest rule read the Profit of the last 12 months as the Rate stress test does, withheld for its reasons; the Category increase rule compares the last 12 months with the 12 before; Liquid asset coverage reads the last 12 complete calendar months, or the 6 to 11 there are.
- **Thresholds are product heuristics**, not financial standards. They live in one versioned module, and each insight states its own.

## Considered Options

- **A score out of 100.** Rejected: its weights would be arbitrary, it would hide which figure moved it, and it turns an instrument into a grade.
- **Ranking insights by a weighted number.** Rejected: it is a hidden score, and no reader could say why one insight stands above another.
- **Annualising the Period's Profit.** Rejected: 90 days times four repeats or misses a bonus, a tax bill or a yearly premium, and it would disagree with the Rate stress test beside it.
- **Editable thresholds.** Not chosen for now: they need storage and a settings page before it is known which ones matter.

## Consequences

- Financial health can state a loss over the Period while Rate headroom, over 12 months, is positive. Each names its dates.
- Its shares are of Income and of Expense, so they differ from Analytics' rings, which are of Received and Spent. Each names what it is a share of.
- Changing a threshold or a severity changes the version, not past results: there are none.
