---
status: accepted
---

# The Mortgages page is a cross-section of the Real Estate

The Mortgages page was one table: a row per Real Estate, the Mortgages secured on it under it. It gave every figure, but every row had the same height, so nothing showed how large one Real Estate's debt is beside another's, or how near each stands to the lending limits. We decided that the page draws each Real Estate as a column on one scale: its debt stacked from the ground, a layer per Tranche, its Equity above, with lines at a Loan-to-value of ⅔ and 80%. One opens in place into its Mortgages and Tranches, and the figures over the page turn to its own.

The design was chosen from three working prototypes (commit `ad42737`).

## Considered Options

- **An instrument for Loan-to-value, dragging the values to see the room left (Stress test).** Not chosen: it answers a question asked now and then, and says little about the Mortgages themselves.
- **The debt over time, each Tranche ending at its Maturity date (Runway).** Not chosen: it shows best what matures when, but the Real Estate and its Equity come second. A Mortgage's own page already reads by time.
- **Keeping the table under the drawing.** Rejected: both would name every Real Estate and Mortgage.

## Consequences

- A Mortgage's figures and its link are one press away, no longer on the page as it opens. The open Real Estate is in the URL (`?open=`), so the way back from a Mortgage finds it again.
- Mortgages of two Real Estates are no longer compared side by side as rows.
- The page reads every open Tranche, in the same fixed number of queries as before.
- A debt larger than its Real Estate's value makes the column as tall as the debt, so its lines stand lower.
- A balance with no FX rate cannot be drawn: that Real Estate shows its value alone, and the figures it would count in show a dash.
