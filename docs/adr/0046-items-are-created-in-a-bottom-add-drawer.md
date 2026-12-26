---
status: accepted (amended by ADR-0058: the drawer comes from the right, and editing uses it too)
---

# Items are created in a bottom Add drawer

Every page created its items its own way: a pane, an inline form, a quick entry, a small "New …" menu, a page of its own, each with hand-built fields. We decided that an item is created in one place only, the **Add drawer**: a sheet that rises from the bottom of the screen on every width, opened by the one **Add button** at the right of the page's title row. The URL opens it (`?add=<kind>`, the page's other parameters kept), so a link opens it directly and the browser's Back closes it, as `?selected=` opens the Transaction drawer (ADR-0024). Its fields, and every shared form field, are shadcn/ui components (Radix, and vaul for the drawer), restyled with the design tokens: shadcn's colour names are aliases of the tokens, never values of their own (ADR-0028), and the app stays dark only (ADR-0017).

ADR-0024 rejected a bottom sheet for viewing a Transaction: on a wide screen it covers most of the list, and the open row has to be scrolled to the top to stay in view. Creating differs on both counts. A create form has no list row to keep in view: the item doesn't exist yet, and the page shows it once created. And the same container on every width is the point here: adding anything should feel the same on a phone and a desktop, and a bottom sheet is what a phone expects. On a wide screen the sheet spans the width while its form keeps a centred, readable column (`max-w-xl`), and it never rises above 90% of the screen, so the page stays in sight behind it.

## Considered Options

- **Keep each page's own way of creating.** Rejected: where to look, what the button says and how the form behaves change from page to page.
- **A side drawer, as the Transaction drawer.** Rejected: on a phone it is a full-screen page, and a short form (a Bank, a Tag) floats in a tall empty panel on a desktop.
- **A centred dialog.** Rejected: on a phone it is cramped, and it cannot be swiped away.
- **A page of its own for each create, as New Rule was.** Rejected: it leaves the page the item belongs to, and the item is not shown where it was added.

## Consequences

- The sheet is a floating layer (ADR-0027): translucent `surface` that blurs the page, in a `rule-strong` edge with a deep shadow, over the dialog's dim (`paper/60`, not blurred); opaque under the opaque fallback. It rises with the navigation motion (ADR-0012) and not at all under reduced motion.
- Esc, the dimmed page, a swipe down, Cancel and Back close it, asking "Discard unsaved changes?" first when the form was changed; focus returns to the Add button. Cancel and the submit button stay in view at its foot however long the form.
- After a create the drawer closes, the page's status region announces "<Item> <name> added." and the page shows the item, selecting it where the page selects items.
- A page with nothing yet shows a one-line empty state beside the Add button; no form opens on its own. A missing prerequisite is said inside the drawer, with a link to the prerequisite's own Add drawer; the Add button is never disabled.
- Editing stays where it is; it only takes the same fields. The Transaction drawer stays a side drawer.
- The create server actions return the created item instead of redirecting, so the drawer owns closing, announcing and selecting; Rule's save action is split in two, a create and an update, for the same reason.
- Like Accounts, Tags, Payees and Category groups open the created item after a create, so the user carries on with it.
