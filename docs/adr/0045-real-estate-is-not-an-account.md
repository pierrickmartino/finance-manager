---
status: accepted
---

# Real Estate is not an Account, and Net worth counts it

A Mortgage counted against Net worth while the property it paid for counted for nothing, so a household that owns its house read as millions poorer than it is. We decided that Net worth adds every Real Estate's value, and that Real Estate is a term of its own, not an Account kind: an Account is a ledger at a Bank, with an IBAN, Transactions and Imports, and a property has none of these. A Real Estate's value comes from Valuations entered by hand, the latest on or before a date, nothing before the first; it is always in the Base currency. Each Mortgage is secured on one Real Estate, which gives each Real Estate its Equity and Loan-to-value.

## Considered Options

- **A "property" Account kind, valued by Balance snapshots.** Rejected: it reuses the Account pages, but needs an invented Bank, no IBAN, and an exception in every rule that assumes Transactions (Imports, the Completeness check, the Ledger).
- **Leave Mortgages out of Net worth.** Rejected: it hides the largest debt from the main figure.
- **A second total without loan Accounts, Net worth unchanged.** Rejected: Net worth would stay wrong; a second figure only works around it.

## Consequences

- The Accounts page total stays "Net worth" and lists each Real Estate under the Accounts, so it matches Analytics; narrowed to one Account kind, it leaves Real Estate out.
- Analytics measures the Valuation effect, the change in Real Estate values over a stretch, apart from the FX effect, as ADR-0041 does for FX, never as a remainder.
- A sale is a last Valuation of zero on the sale date, so past Net worth stays right; a Real Estate cannot be deleted while a Mortgage names it.
- Real Estate is CHF only. A property valued in another Currency would need its own Currency and a place in the FX effect.
