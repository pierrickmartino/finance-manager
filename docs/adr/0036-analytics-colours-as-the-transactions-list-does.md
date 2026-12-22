---
status: accepted
---

# Analytics colours amounts as the Transactions list does, and its ring names five parts

The Analytics critique found every outflow in Recent transactions in coral with a coral tick beside it, so ordinary groceries read as alarms, against the design principle that colour means something. It also found Spending by Category telling eight parts apart by nearly the same teal: past the ramp's five steps, the ring reused two of them at 60% opacity.

- **Recent transactions colours as the Transactions list does** (`amountClass`, `classificationKindClass`, `src/app/transactions/transaction-display.tsx`): money in stands out in `positive`; money out, most rows, stays in ink; a Transfer's Category words are `info` and Unclassified's `warning`. Coral is left for an outcome that is bad, as the change lines use it.
- **No coloured tick beside each row.** The sign on the amount already says which way the money moved, and a screen reader still hears "Received", "Paid" or "Transfer" first. A bar down one side of a row is also a pattern the design floor rules out.
- **The ring names at most five parts, one flat step of the ramp each** (`RING_TONES`), then "Other", then Unclassified. Five tones are the ramp's own; past them, shades were translucent repeats no one could match to the list.

## Considered Options

- **Amounts in every legend row of the large ring.** Not done: the large ring's list names each part by its own name and share by design, its amount shown in the hole on hover or focus, which already links each row to its part. (Superseded by ADR-0047: the list carries each amount.)
- **More tones from the chart palette for the ring.** Rejected: the ring draws in the ramp, Analytics' atmosphere (ADR-0017), and categorical hues would turn it into a second legend to learn.

## Consequences

- A Period with more than five Expense Categories shows the rest as "Other", which opens their Transactions together.
