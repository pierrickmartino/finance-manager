---
status: accepted
---

# The Banks page is a skyline

The Banks page was a master / detail: the Banks with their CHF totals on the left, the selected one's Accounts on the right. It gave each total as a figure, so nothing showed how the money is spread over the Banks, nor which Account makes a Bank's total. We decided that the page is a skyline: a column per Bank, each Account a block as tall as its CHF value, what is held above a zero line and what is owed below it, all at one scale. Picking a Bank widens its column into its detail while the others narrow. No Bank is open at first, as the skyline is an answer by itself.

A mortgage dwarfs every Account, which ADR-0053 gave as the reason against drawing the Accounts page this way. So loan Accounts are left out of the drawing until asked for, and the page always says what they come to. Every total still counts them.

The design was chosen from three working prototypes (commit `e979b11`).

## Considered Options

- **The Transfers between Banks as arcs, by month (Exchange).** Not chosen: no other page shows it, but it answers what moves, not what each Bank holds.
- **A deck of cards, one per Bank, stacking as the page scrolls (Deck).** Not chosen: it shows one Bank at a time, so it compares them badly, and takes the most scrolling.
- **Keep the first Bank open, as before.** Rejected: the detail would take half the skyline's width before anything was asked.

## Consequences

- A Bank with nothing but a loan has an empty column until loans are drawn.
- The open Bank stays in `?bank=`, so links from Analytics still open it, but a link without it, or to a Bank that is gone, opens none.
- Opening a Bank only changes the URL, so the column widens at once, without asking the server.
- Below `xl` a column has no room for its detail, which opens under the skyline instead.
- The ramp's marks, until now Analytics' and an Account's tiles', also draw these blocks.
- With more Banks than fit, the skyline scrolls sideways in its own box.
