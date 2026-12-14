# Mortgage principal is a Transfer to its Tranche

Each Tranche of a Mortgage is a loan Account whose balance is computed from its opening balance (the amount borrowed, on its start date) and its Transactions, like any other Account. A Principal repayment is a Transfer from the paying Account to the Tranche, and Mortgage interest is an Expense that names its Tranche. We decided this so that the outstanding balance follows every repayment without a hand-entered Balance snapshot, and so that paying down the debt leaves Net worth unchanged, which is what happens: cash and debt fall by the same amount. Balance snapshots on a Tranche become checks, as they are for any other Account. This replaces ADR-0004's note that loan principal is a Split line under a Capital Category.

## Considered Options

- **Principal as a Capital line, the loan tracked by Balance snapshots** (the earlier practice). Rejected: a repayment reads as wealth leaving the household, the balance only moves when a snapshot is entered, and what reduced the debt cannot be told from what it cost.

## Consequences

- Existing snapshot-only loan Accounts that become Tranches are converted: their earliest snapshot becomes the opening balance and the later ones become checks.
- Refinancing a Tranche at its Maturity date opens a new Tranche, which repays the old one in full by a Transfer; the old one closes at zero and stays in the Mortgage's history.
- Indirect amortisation (a 3a Account pledged to the Mortgage) does not move any Tranche's balance; it shows only in the Mortgage's Net debt.
