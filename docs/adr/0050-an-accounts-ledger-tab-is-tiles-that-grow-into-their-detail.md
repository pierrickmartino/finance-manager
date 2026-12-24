---
status: accepted (amended by ADR-0056: the Period control stands in the page header, above the tabs)
---

# An Account's Ledger tab is tiles that grow into their detail

An Account's page opened on its whole Ledger: every row, and no answer to "where did the money go" or "do the balances agree" without leaving. We decided that the Ledger tab shows the Ledger's Period as tiles, one a question: Balance, Money in and out, Spending by Category, Spending by Payee, Statement balances, and the Ledger's latest rows. A tile grows in place into a dialog with its detail, the last one into the whole Ledger as it was. The open tile is in the URL (`?tile=`), so it can be linked to and the browser's Back closes it.

The growth is a shared-element animation drawn by the `motion` library, not a view transition (ADR-0012), which stays the rule for navigations between pages. Both ends are on one page here, the reason ADR-0012 gave for not using the library between pages, and a spring can turn round when a tile is closed while still opening. Motion shows only a change: a tile opening, a chart or an amount going from one Period to the next. Nothing animates as the page loads, and under reduced motion every change is instant.

The design was chosen from three working prototypes (commit `f8896df`).

## Considered Options

- **A balance chart that scrolls with the Ledger (Playhead).** Not chosen: it reads one figure very well and answers the other questions no better than before.
- **Months on a rail with one month beside it (Month desk).** Not chosen: strong for reading one month, weak for the Period as a whole.
- **Grow the tile with a view transition.** Rejected: opening only changes the URL, with no navigation to carry it, and an interrupted view transition jumps to its end.
- **Keep the open tile in component state.** Rejected: a mismatch, a Transaction's "← Ledger" and a Period change all need to lead back to an open tile.

## Consequences

- The Ledger is one click further away. Links to a row of it (a mismatch, a Transaction in its Ledger) open its tile directly, and `?selected=` alone implies it.
- Spending is counted as Analytics counts it, by Split line and net of refunds, but in the Account's own Currency (`readLedgerSpending`).
- A mismatch no longer heads the Ledger tab: the Statement balances tile takes the warning edge and says so, also when the mismatch falls outside the Period, and its detail holds the notice. Manage still shows the notice.
- The ramp's marks, until now only in Analytics' Cards, also draw these tiles.
- The page ships the `motion` library to the browser.
