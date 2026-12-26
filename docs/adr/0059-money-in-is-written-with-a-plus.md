---
status: accepted
---

# Money in is written with a plus

A UX audit found the same receipt written three ways: "CHF +8'500.00" in green in Analytics' Recent transactions, "CHF 8'500.00" in green in the Transactions list, and "CHF 8'500.00" uncoloured in an Account's Manual transactions and in an Import. ADR-0044 had kept the plus for a change. We decided that the amount of a Transaction says which way the money went by its sign as well as its colour, everywhere.

- **Money in carries a plus and is `positive`**: "CHF +8'500.00". Money out carries its minus and stays in the text's colour, as expenses are most rows (ADR-0036).
- **It covers one movement of money**: a Transaction, a Split line, a row of an Import, and what a Transaction adds to a Drill-down. `TransactionAmount` draws it; a sentence naming one takes `fmt.amount` with `hasPlus`, without the colour.
- **It does not cover a balance, a total or a figure**, which carry no plus (ADR-0044), nor a column that already says the direction, as the Ledger's In and Out do. A form's amount takes no sign: Money out or Money in is chosen beside it.
- **A chart of money in and out may fill money in with `positive`**, as an Account's Money in and out does: there the colour means what it does on an amount.

## Considered Options

- **Drop the plus from Analytics.** Rejected: the colour alone would say the direction, which a reader who does not tell green apart would miss.
- **Colour money out `negative`.** Rejected, as in ADR-0036: ordinary groceries would read as alarms.

## Consequences

- A row of an Import that is already imported keeps its quiet colour, its plus included.
- ADR-0044's rule on how a signed amount is written stands: the code, then the number with its sign.
