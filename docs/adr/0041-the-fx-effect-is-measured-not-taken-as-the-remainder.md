---
status: accepted
---

# The FX effect is measured, not taken as the remainder

The Profit and loss bridges Net cash flow to the change in Net worth over the Period through the FX effect. The FX effect is measured on its own: each non-CHF Account's balance at the Period's start and each of its amounts in or out since are valued at the FX rate at the Period's end instead of the rate on their own date, plus what each cross-currency Transfer gained or lost against the FX rate on its date. Whatever else moved Net worth shows as Other balance changes, only when it is not zero in the Period or its Comparison period, so the rows always add up to the change in Net worth and the FX effect holds nothing but FX.

## Considered Options

- **Take the FX effect as the change in Net worth less Net cash flow.** Rejected: it is one subtraction, but every other change of balance would read as currency movement: an Account opening within the Period with its opening balance, a loan's Balance snapshots, an Account left out for want of an FX rate. A CHF-only loan could show an FX effect.
- **Show cross-currency Transfer slippage as its own figure.** Rejected: it is a currency effect, usually small, and one FX figure reads more simply than two.
- **Put the FX effect on the Net worth Key figure, or on its own Card.** Rejected: the Net worth Key figure's change is measured from the end of the previous interval, not over the Period, and a new Card adds a mark for one number. The Profit and loss is already read over the Period and is the page's spine.

## Consequences

- The FX effect, Other balance changes and the change in Net worth have no Transactions behind them: they open the Accounts, not a Drill-down. A per-Account or per-Currency split of the FX effect is left for later.
- The FX effect and Other balance changes are neither good nor bad. They are compared with the Comparison period when the Account data reaches back to its start; the coverage rule for flows (ADR-0032) does not apply, as neither is a flow.
- The FX effect row is hidden when no Account outside the Base currency holds or moves money in the Period or its Comparison period.
- A cross-currency Transfer whose sides fall on different days counts its slippage in the FX effect on the later side's date. Until then the money in transit, out of one Account and not yet into the other, is an Other balance change, so a Transfer spanning an interval's end or the Period's start moves Other balance changes in one stretch and back in the next.
- A corrected or backfilled FX rate changes the FX effect along with every other figure (ADR-0002).
