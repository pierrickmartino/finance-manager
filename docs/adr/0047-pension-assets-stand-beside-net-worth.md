---
status: accepted
---

# Pension assets stand beside Net worth; locked money is no longer Liquid

A pension fund balance is often one of a household's largest assets, and the app had no place for it, while 3a balances counted as Liquid assets although they can only be withdrawn in specific cases. We decided to sort wealth by what the household can do with it. Liquid assets hold what can be used. Locked holds 3a Accounts and Life policies tied to 3a, which still count in Net worth. Pension assets (pension fund and vested benefits) stay out of Net worth and count only in a second figure, Net worth including pension. Pension assets and Life policies are terms of their own, not Accounts: like Real Estate (ADR-0045) they have no ledger, only values entered by hand from a certificate, in the Base currency and before tax.

## Considered Options

- **Count Pension assets in Net worth.** Rejected: the money cannot be spent, sold or freely borrowed against, and its yearly jumps would hide the changes a monthly review looks for.
- **A switch that adds Pension assets to Net worth.** Rejected: one label would name two figures.
- **A "pension" Account kind, valued by Balance snapshots.** Rejected: it needs an exception wherever an Account is assumed to have Transactions and Imports, as a property would.
- **Show values after withdrawal tax.** Rejected: the tax depends on canton, year, amount and staggering, so the figure would be a guess that looks exact.
- **Link a buy-in to its Pension asset, raising its value by itself.** Rejected: a new kind of link for a rare event. A buy-in stays a Capital Transaction, and the user enters a new value.

## Consequences

- ADR-0045 rejected a second total because it left the main figure wrong. Here the main figure keeps a clear meaning, wealth outside the pension system's second pillar, and the second figure is always named in full.
- A buy-in lowers Net worth by what was paid, for good. Net worth including pension stays level only once the new value is entered.
- The Valuation effect widens to Life policies, because they count in Net worth. Pension assets never enter the Profit and loss.
- A Life policy's first value reads as a gain on its date, as a Real Estate's does, so it should be dated from when the household's records start.
- Between two values the last one holds. A value older than 15 months raises an Attention item, so an old figure does not pass for a current one.
- 3a stays an Account, since it receives Transfers and can be pledged. Net debt does not change.
- Values are CHF only. A foreign-currency policy, such as an *assurance-vie*, would need its own Currency and a place in the FX effect.
