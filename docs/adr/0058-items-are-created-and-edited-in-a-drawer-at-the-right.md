---
status: accepted
---

# Items are created and edited in a drawer at the right

ADR-0046 gave creating an item one place, a sheet rising from the bottom of the screen, and left editing where it was. A UX audit then counted five ways to edit: a menu's panel, a fold, a section always open, a page of its own and the Transaction drawer. The app also had two kinds of drawer, one from the bottom to add and one from the right to read a Transaction. We decided that an item is created and edited in one kind of drawer, which comes from the **right** on every width.

This replaces ADR-0046 on where the drawer stands and on editing. The rest of it holds: the Add button, the URL that opens the drawer, the fields, the footer, the unsaved-changes question and what follows a create.

- **One look for every drawer** (`DRAWER_LOOK_CLASS`): opaque `paper` edged in the accent, the screen's full height, the page dimmed behind it. The Add drawer is as wide as a form, 576px; the Transaction drawer stays wider, as it holds more than a form. Both take the whole width on a phone.
- **Editing opens the same drawer**, named in the URL by `?edit=<kind>` (and `&item=<id>` where the page shows several of the kind), with the fields the item was added with, the same footer (Cancel, then Save). Delete stands in it unless the item's own view already offers it beside Edit, as a Rule's and a Transaction's do. It asks "Discard unsaved changes?" as adding does.
- **Three things are not a form of an item, and stay where they are**: a dated value's or a condition's row, edited in place; a merge or a move, in a menu; and a choice that saves as it is made (Settings, a Category's Tax group).

## Considered Options

- **Keep the bottom sheet, and edit in it.** Rejected: on the desktop the app is mostly used on, it covers the page's width for a narrow form, hides the item being edited, and is unlike the drawer a Transaction opens in.
- **Add from the bottom, edit at the right.** Rejected: the same fields would open from two edges.
- **A page of its own for each edit, as Edit Rule is.** Rejected: it leaves the list or the figures the item was opened from.

## Consequences

- ADR-0046 rejected a side drawer because a short form floats in a tall panel, and because on a phone it is a full screen. Both are true and accepted: one place to look is worth the empty space, and a full screen suits a form with the keyboard open.
- The drawer is no longer a floating layer that lets the page through (ADR-0027): only its backdrop is.
- A swipe to the right closes it, where it was a swipe down.
- The Add drawer moves with this decision. Editing moves item by item after it. Manual transaction and Rule have moved, and their pages are gone; so have Real Estate, Pension asset, Life policy, Holder, Payee, Tag, Category, Category group, Bank and Tax group. Left to move: Account, Mortgage and Tranche. Until an item has moved, it is edited where it was.
