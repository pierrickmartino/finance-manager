---
status: accepted
---

# Nothing is said twice, and no container stands empty

ADR-0064 closed the scales. A second audit read every page as rendered, at 1440px and 390px, with two years of data. The spaces held. What was left was not a matter of steps: a fact stated two or three times on one screen, a container drawn around nothing, and columns that missed each other by a few pixels.

We decided:

- **Body text has a size.** `body` takes `text-sm`. Text that named no size took the browser's 16px, a step ADR-0064 had removed, where its test could not see it: on the insight's sentence, the Net worth row and others. The test now reads the base too.
- **What the page header says, the page does not repeat.** The Period's dates and today are left to it: in Financial health's rows, over a Mortgage's Period, on Pension and on an Account. An Account's Currency joins its header, so its lists can stand bare.
- **A group of one is its one row.** In Account balances, a side's subtotal stands beside its label, and a side with one row has neither a subtotal nor a bar, which would be full.
- **An empty field, a History with no entry and a default state draw nothing.** A Transaction lists the fields its bank gave. "Imported" is no longer a badge; "Manual", the exception, is.
- **Split and Transfer are two buttons until one is set**, on a Transaction's page as in its drawer, instead of a card each.
- **Columns beside each other end together.** On Analytics the spending insight's chart takes the height the aside leaves it, up to a tile of 640px, which fits under the sticky header. Past that, with many Banks, the aside runs on alone.
- **What is usually empty comes last.** Capital movements closes Analytics, one line high in most Periods. The EUR FX rate takes its place beside Income vs. expense. This replaces that part of ADR-0031's order.
- **A mark is named where it stands.** "Today" is written over its line on the Tranches' axis, in place of a sentence explaining it.
- **An FX rate beside an amount has four decimals** everywhere (`fmt.rate`).

## Considered Options

- **Hide the Capital movements Card when it is empty.** Rejected: "No Capital moved" is an answer, and a Card that comes and goes makes the reader look for it.
- **Move Recent transactions under the insight to fill the spine.** Rejected: the two columns' heights depend on how many Banks there are, so another number of them would open the hole again. A chart that grows closes it for the usual numbers, and narrows it for the rest.
- **Show a rate's every digit.** Rejected beside an amount: ten digits outweighed the balance they explain. Rates typed by hand keep theirs (`fmt.exactRate`).

## Consequences

- On a phone, a Drill-down with a "Counted" column shows that amount alone; the Transaction's own amount is a tap away.
- A new empty state is first asked whether its container should be there at all.
