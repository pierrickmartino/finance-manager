---
status: accepted
---

# An imported row can take over a Manual transaction

An Account kept by hand can gain an Import format (ADR-0003), so its first Imports overlap Transactions the user already typed and classified. We decided that a row can be linked to a Manual transaction: the Transaction stays the same one, keeps its classification, and becomes imported, taking the bank's date, description and Fingerprint. A Manual match has the same amount and a date within 5 days, because typed dates are often a day or so off, and nothing is linked unless the user chooses it. Undoing the Import turns a linked Transaction back into the Manual transaction it was, with its typed date and description, instead of deleting it. This holds for every Import format.

## Considered Options

- **Keep the Manual transaction and skip the row.** Rejected: it never gains a Fingerprint, so every later overlapping file asks again.
- **Delete the Manual transactions and import everything.** Rejected: it loses their Payees, Categories, Tags, Splits and Transfers.
- **Link but leave the Transaction Manual.** Rejected: its date and amount would stay editable, so it could drift from what the bank says.

## Consequences

- Undo no longer only deletes. It must know the typed values of each linked Transaction.
- The rule that an imported Transaction's bank fields never change gains one exception: undoing the Import that linked it.
