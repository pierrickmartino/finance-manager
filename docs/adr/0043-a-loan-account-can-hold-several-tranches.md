# A loan Account can hold several Tranches

Swiss banks usually book every Tranche of a Mortgage in one loan Account, and its export shows only that Account's movements. We decided that a Tranche is a part of a loan Account rather than an Account of its own: the Account keeps its one balance, computed from its opening balance and its Transactions as ADR-0042 set out, and each Tranche has its own amount borrowed, start date and terms. A Principal repayment names its Tranche, as Mortgage interest already does, and a Tranche's balance is its amount borrowed less the repayments naming it. This replaces ADR-0042's "each Tranche is a loan Account"; the rest of ADR-0042 stands.

## Considered Options

- **One loan Account per Tranche** (ADR-0042 as first built). Rejected: a bank holding all Tranches in one Account would force the user to invent Accounts the bank doesn't have and move each imported Transaction between them by hand; a second Tranche could not start after the Account's first Transaction.
- **Allow both shapes.** Rejected: every figure would need two paths. A bank that does use one Account per Tranche fits this model as Accounts holding one Tranche each.

## Consequences

- A Tranche no longer sets its Account's opening balance; the Account's own opening balance and Transactions give the Account's balance.
- When the Tranches' balances do not add up to their Accounts' balances, the Mortgage page shows the difference as not in any Tranche, so the Outstanding balance still matches what the bank says.
- Refinancing within one Account moves no money: the new Tranche takes over the old one's balance on its start date and the old one closes at zero.
