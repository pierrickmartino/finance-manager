---
status: accepted
---

# The Transactions list opens a Transaction in a drawer

A row of the Transactions list opens its whole Transaction detail (classify, Split, Transfer, bank fields, History) in a side drawer over the list, on every width, instead of the read-only Transaction preview beside it from `xl` up and the Transaction detail's page below. Reviewing and classifying many Transactions no longer leaves the list. The choice was made by prototyping four containers on the real list (side drawer, split view, inline row expansion, bottom sheet); the side drawer won.

The list's URL opens the drawer: `?selected=<id>`, the parameter that used to pick the previewed row. The drawer loads the Transaction by its id, not from the rows on the page, so one that a save takes out of the list, or that sits on another page, stays open. Its Previous and Next (and `j` / `k`) step through the whole list in its order, across pages: `locateTransaction` gives the page each neighbour sits on, and stepping turns the list behind the drawer to it. Esc, the dimmed list and Close all close it, asking before discarding unsaved edits, and focus returns to the row that opened it. The drawer is a modal `<dialog>`, so focus and the screen reader stay inside it while it is open.

The Transaction detail's page stays, for links from elsewhere (Drill-downs, Unclassified, Payees, Tags, Rules) and as the drawer's "Full page". Both show the same parts, loaded by one `loadTransactionView` and drawn from `transaction-sections.tsx`: the page in two columns, the drawer in one, Classification first.

## Considered Options

- **Keep the preview and make it editable.** Rejected: at 20rem it has no room for the Split table, and below `xl` it doesn't show at all.
- **A split view**, the list narrowed to a column beside the Transaction. Rejected in the prototype: the list loses its columns, and phones need another layout anyway.
- **Expand the row in place.** Rejected in the prototype: the list's height jumps under the pointer at each step, and the table's columns constrain the forms.
- **A bottom sheet.** Rejected in the prototype: on a wide screen it covers most of the list, and the open row has to be scrolled to the top to stay in view.

## Consequences

- There is no Transaction preview any more, and a row is one link on every width.
- "← Transactions" on the Transaction detail, and deleting a Transaction opened from a list, return to that list with the Transaction (or its neighbour) open in the drawer, as they used to select it in the preview (ADR-0013).
- The morph (ADR-0012) now runs between the drawer's header and the Transaction detail's header ("Full page" and "← Transactions"). Rows no longer morph, so the name no longer depends on the screen width. Opening, stepping and closing the drawer are not view transitions: the drawer slides in with the navigation motion tokens, and not at all under reduced motion.
