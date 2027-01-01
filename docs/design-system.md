# Design guide

How every page of the app looks and behaves. The pages differ in what they draw (a map, a skyline, a timeline); everything around the drawing is the same on all of them (ADR-0056). This page holds what every page needs. The rest is in four others:

| Read | When |
| --- | --- |
| [Foundations](design-system/foundations.md) | You pick a colour, a size, a corner, a surface or a motion, or lay out for a width or a touch screen. |
| [Primitives](design-system/primitives.md) | You look for the class or component that draws something, a form field, a logo, or add one from shadcn/ui. |
| [Charts and Analytics](design-system/charts.md) | You draw a chart, or work on Analytics or Categories per interval. |
| [Page notes](design-system/pages.md) | You change a page: its own layout and behaviour, and the app shell. |

## In short

The app is dark only (ADR-0017): light ink and one desaturated blue accent on graphite (ADR-0028), one face, Archivo (ADR-0029), flat opaque containers in a hairline (ADR-0027).

| What | Rule |
| --- | --- |
| Page title | 24px, in `PageHeader`, with the Period and the main action at its right |
| Main figure | 30px, 20px on a phone; its label 14px |
| Section title | 18px, display face. A group's label 12px, `muted`. Nothing between |
| Controls | 32px on the page, 28px in a card's head, a row or a toolbar; the same on a touch screen, with an invisible 44px target the primitives add (ADR-0060) |
| Space | 24px between sections, 12px from a title to its content, 8px within a group |
| Scale | Spaces are 4, 8, 12, 16, 24, 32 or 48px, nothing else (ADR-0064) |
| Body text | 14px, set on `body`: text that names no size is body text |
| Once | What the page header says, the page does not repeat; a group of one has no subtotal; an empty field has no row (ADR-0065) |
| Inset | 16px in a card or a tile, 24px in a drawer or a dialog (16px on a phone), 12px in a table's cell |
| Width | Data takes the full width; a form at most 576px |
| Totals | Whole units, cents in the tooltip. One balance, one Transaction keeps its cents |
| Dates | The Settings format, a dash in a range. A month's name is for an interval |
| Blue | What is selected or focused, or the point of a chart. Never a link |
| Green, red, amber | Good, bad, asks for attention. Never a plain fact |

## Building a page

1. Open with `PageHeader`; fill its slots and lay out nothing there yourself.
2. Lead with the page's figure or its `KeyFigures`, unless the page is a list.
3. Put a list's controls in one `Toolbar`, its records in a `DataTable`.
4. Create items in the Add drawer, from the page's one Add button; edit them in the same drawer (ADR-0058).
5. Give a page of the Pages menu its `loading.tsx`.
6. Style with tokens (`src/app/globals.css`) and primitives (`src/components/surface.ts`). When neither covers a need, add one first, then use it, and write it down here.

**What checks it.** ESLint refuses what a page may not write by hand (`eslint.config.mjs`): an `h1`, a bare table, a native select or checkbox, an underline, a typed arrow, a status tint, capitals, a size past the main figure's. In `e2e/`, `page-header`, `controls`, `figures`, `tables` and `toolbar` check the rules below on real pages, and `design-system` checks contrast, focus, surfaces and the dark scheme. `src/lib/color/design-tokens.test.ts` checks the colours, `src/components/design-scale.test.ts` the spaces, sizes, corners and shadows.

## The page header

Every page's title area is a `PageHeader` (`src/components/page-header.tsx`): the page fills its slots and lays out nothing there itself, so the title, the Period and the main action stand in one place across the app. A Transaction's own page is the one exception: its name heads the card it morphs from (ADR-0012).

- **Slots.** On the left the title (`PAGE_TITLE_CLASS`, the page's one `h1`) and beside it, in `muted` `text-xs`, its `context`: one line, such as the Period's dates and a count, or what the item belongs to; then its `notes`, what the page says of its own state (pinned Cards, an unknown Period, Unclassified's target). On the right, always in this order: the `secondary` action (`SECONDARY_BUTTON_CLASS`: Import a file, Apply all Rules, Critique prompt, Edit on an item's own page; an Account with an Import format has both Import a file, left out on a phone, and Edit), the `period` (the Period control, or the date a Real Estate is read on), and the `primary` one, the Add button. `back` stands above the title, only where the trail can't return to the page as it stood; it is null otherwise (`openingPageLink`), never an element that draws nothing, or the title stands lower.
- **The Period's dates** always stand first in the context of a page read over a Period (`PeriodDates`, `src/components/period-dates.tsx`), the picked preset's while its page is read (ADR-0035). On an Account they and the Period control show on the Ledger tab only.
- **On a phone** the title keeps the actions beside it, then the context and the Period each take a row. With no main action (Analytics) the context stays beside the title.
- **Sticky** on Analytics, Categories per interval and Financial health only (`isSticky`), on the page's own fill.
- **An explanation is not context.** How the page works goes in a `muted` `text-xs` line at the page's foot (Rules, Mortgages, Pension, Unclassified, Tags, Recurring payments).
- **The browser's title** is the page's heading, an item's own name included ("Carouge mortgage · Finance Manager"; `namedMetadata`, `src/server/page-metadata.ts`), so tabs side by side can be told apart.
- **Tabs** stand straight under the header, whichever is open: a figure or a notice that shows on one only comes under them.
- **Pending.** Picking a Period shows the new choice and its dates at once, and dims the page until it arrives (ADR-0035).
- 8px above the title, and `gap-6` from the header to what follows. `e2e/page-header.spec.ts` checks every page: one header, its title at one height, and no sideways scroll at 390px.

## Buttons and links

What an action does decides its look, never the page it is on. **If it changes something, opens a form or opens a menu, it is a button; if it goes elsewhere, it is a link.** One exception: a secondary button in the page header may lead to a page for doing something (Apply all Rules).

- **Two heights**, borders included: 32px (`min-h-8`) on the page, for buttons, fields and the segmented control, so what stands side by side lines up; 28px inside a card's head, a row or a toolbar.
- **One primary per view.** Where the page header holds one (Add), a form lower on the page submits with `tone="secondary"`, and so does a search. The Add drawer and the sign-in page are views of their own.
- **Edit** is a quiet button ("Edit Payee"), first in the ⋯ menu where a row has one (the menu closes, and focus goes back to its toggle once the drawer closes), or the pencil in a row of a table or list. **Delete** is `DANGER_BUTTON_CLASS`, or the trash can in such a row; both ask first (`ActionForm`'s `confirmMessage`, or `ConfirmActionButton`, whose `look` is `danger`, `row` or `secondary`). An action that can't be undone (Archive Account) looks as Delete does, and its question says "This can't be undone"; one that can be done again (Undo import) is secondary.
- **Five links.** Among words, `TEXT_LINK_CLASS`. Alone on its line, `GoLink` going deeper ("All 12 Transactions") or `BackLink` returning to a page as it stood ("Analytics", said as "Back to Analytics"), both in `src/components/links.tsx`. A row's name, `ROW_LINK_CLASS`. An amount, `FigureLink`. None is blue: `accent-ink` marks what is selected.
- **Icons** are drawn with `Icon`: the plus only on Add, 16px, or 12px inside a control, a chevron on what opens a menu (`Menu` draws it after its words), an arrow on a link that stands alone. Never a typed arrow or cross, except between an old value and its new one ("A → B") and on a key's cap. A fold's toggle shows the chevron `globals.css` draws in place of the browser's triangle.
- ESLint refuses an `underline` class written by hand and a typed arrow in a link or button (`HAND_WRITTEN_LOOKS` in the ESLint config); `e2e/controls.spec.ts` checks the heights.

## Figures

One rule for every amount and date the app states.

- **Key figures.** A page with several leads with one ruled row of them (`KeyFigures` and `KeyFigure`, `src/components/key-figures.tsx`): a `rule` above and below, hairlines between from `lg`, two by two below it. Each is its label (`FIGURE_LABEL_CLASS`), its amount (`HEADLINE_AMOUNT_CLASS`), then a `muted` note, or its `detail` (its change, as a link). Analytics' row is drawn the same way, with sparklines. A page with one figure sets it without rules. No page has a size of its own; ESLint refuses one written by hand.
- **Facts.** The small facts of an item or a file (a Rule's counts, an Unclassified group's dates, what an Import holds, a Ledger's money in and out) are `Facts` and `Fact` (`src/components/facts.tsx`): a row that wraps, two by two on a phone, each its label (`GROUP_LABEL_CLASS`) over its value in 14px, with no box. The fields of one record, read one under the other, stay a list (a Transaction's bank fields).
- **Cents.** A total is in whole units, its cents in its tooltip (`TotalAmount`, `src/components/total-amount.tsx`): Net worth, a Bank, a Category, a Payee, a Tag, a Holder, a yearly cost. One balance, one Transaction and one Recurring payment keep their cents (`fmt.amount`), as they are checked against a statement. Real Estate is always whole (ADR-0045).
- **The code first.** "CHF -250.00", and in a change "CHF +250.00" (ADR-0044).
- **One Transaction's amount** is a `TransactionAmount` (`src/components/transaction-amount.tsx`) in every list and detail: money in with a plus, in `positive` ("CHF +8'500.00"); money out with its minus, in the text's colour (ADR-0059). A Split line's and an Import's row are written the same way; in a sentence, `fmt.amount` with `hasPlus`. A balance or a total carries no plus, nor does a column that says the direction.
- **Colour.** A balance is stated in `ink`, at any sign: Net worth, a Bank's total, an Account's balance, a loan's included. A change is `positive` or `negative` by its direction, and a flow below zero is `negative`.
- **Signs.** A label that says which way the money goes carries no minus: "Money out CHF 48'764", "Outstanding balance CHF 620'000", "Net debt" (`owedOf`, `src/lib/mortgages/owed.ts`, for a loan's balance, a Tranche's on every page included), "Spending by Category". A net or a balance under a neutral label keeps its sign: "CHF -639".
- **Changes.** The change under a figure is its arrow, its signed amount, its % when that says something, then what it is compared with: "↗ CHF +500 · +25.0% since 31.12.2025" (`FigureChange`, `src/components/signed-change.tsx`; `ChangeLine` on Analytics, where it opens a Drill-down). A change in a table's row is its signed amount alone (`SignedChange`).
- **Dates.** A full date is always written in the format chosen in Settings (`fmt.date`), a Tranche's name and an estimate ("around 05.04.2025") included. A month's name is for an interval only ("Dec 2025"). A range takes a dash: "25.12.2025 – 24.12.2026" (`periodDates` with `fmt.date`). The Critique prompt, a text for a model, alone writes them in words.
- **Titles.** A section's title, a tile's and a Bank's in the Accounts list are `SECTION_TITLE_CLASS`; a label over a group is `GROUP_LABEL_CLASS`; there is nothing between the two.

## Tables

A table of records is a `DataTable` (`src/components/data-table.tsx`), and its cells take that file's classes, so every one reads the same.

- **In a card**, its column heads small and `muted` (`GROUP_LABEL_CLASS`) over a hairline, its rows divided by `rule`. `isPlain` drops the card for a table already inside one (Unclassified's group, the Split lines, an Import preview's choices).
- **Columns in one order**: the date first, `muted` (`DATA_DATE_CLASS`); then what the row is; then the rest; amounts right-aligned (`DATA_NUMBER_CLASS`); a row's actions last, as icons. Cells are centred on their row's height.
- **On a phone** it never scrolls sideways: the columns that don't tell rows apart wear `DATA_WIDE_CLASS` and hide, and a second line under the row's name (`DATA_PHONE_LINE_CLASS`) says what they held.
- **A row that opens its record** opens it wherever it is pressed: `DATA_LINK_ROW_CLASS` on the row, `DATA_ROW_LINK_CLASS` on its link. It is `sunken` on hover; a selected or ticked row is `accent-tint` (ADR-0044).
- **A long table is read by page**, 50 rows each, under `Pagination` (`src/components/pagination.tsx`), the page in the URL (`?page=`): the Transactions list and History.
- **With no row** it says so in the table's place (`empty`, required).
- **A Transaction is named one way** in every list: its Payee, or the bank's text made readable, over its Category, the bank's text, its Account and its Tags (`TransactionSummary` and `TransactionMeta`, `src/app/transactions/transaction-summary.tsx`), in the Transactions list, a Drill-down and the Recent Transactions of a Payee, Category or Tag. Analytics' Recent transactions keeps its logo and leaves the bank's text out.

Other tables keep a layout of their own: the Transactions list and the Ledger (their heads look the same), an Account's tiles, the Mortgage page's Pledged 3a, and Analytics' statement and heatmaps. ESLint refuses any other bare `<table>` (`OTHER_TABLES` in its config); `e2e/tables.spec.ts` checks the heads and the fold.

## The toolbar

One row over a list or a drawing (`Toolbar`, `src/components/toolbar.tsx`), with no card of its own: the filter box at the left, the choices beside it, and at the right the order or what is done with the whole list (Export CSV).

- **The filter box** (`FilterBox`, `src/components/filter-box.tsx`) is 288px on every page, the full width on a phone. It filters as you type and keeps the filter in the URL once typing rests (`useTypedFilter`). A link beside it carries what is typed, not yet in the URL. Payees, Tags and Rules use it.
- **A search the server answers** over everything (Transactions, History, Apply all Rules) waits for its button, always Secondary: the page's main action is not a search.
- **Choices** of a few exclusive values are the segmented control: the Period, an order, the Rules' grouping, the Transactions' dates.

## Saving

- **One choice that stands alone saves at once**: a Settings choice, a Category's Tax group, a Rule's switch or its place in the order. It has no Save button. When it could not be saved, the control shows the saved choice again, with the reason.
- **Fields that belong together are saved together**, by a button that says so: every Add and Edit drawer, a Transaction's classification and its Split. Leaving them unsaved asks first (see Editing an item).
- **Never both in one form**: a choice inside a form with a Save button waits for it.

## Notices, badges and loading

- **Anything that asks for action is a notice** in its box (`WARNING_NOTICE_CLASS`), whichever page it is on: Stale FX rates, a Balance snapshot mismatch, an Import whose balances don't add up, rows still to decide. It is a `role="status"` when it stands on the page as it loads, a `role="alert"` when an action just raised it. Amber text or an amber badge only marks a value and asks nothing: "Unclassified", an amount left out, a figure that differs, "Above target".
- **A plain fact is a neutral badge**: a Category, a Payee, a Tag, "Manual". Green is kept for a goal met and for income, `info` for a Transfer.
- **A page of the Pages menu shows its skeleton** the moment it is opened (`PageSkeleton`, `src/components/page-skeleton.tsx`, in each route's `loading.tsx`): its header where it will stand over one quiet block. Analytics, Categories per interval, Financial health and a Transaction draw their own, with their layout. It covers the list alone (`(list)/loading.tsx`), never the pages of its items: a skeleton is sent before the item is looked up, so an unknown one could no longer answer 404. The Transactions list has none, as a Transaction's header morphs back into its row (ADR-0012).
- **An empty list** says so in one `muted` line where the list would stand, and names the way on when there is one.

## Creating an item

An item is created in one place only, the Add drawer, opened by the page's one Add button (ADR-0046, ADR-0058; GLOSSARY).

- **The Add button** (`AddButton`, `src/components/add-button.tsx`) sits at the right of the page's title row on every width, the phone included, as `PageHeader`'s `primary`. It is the view's primary button with a "+" and reads "Add <Item>" in the glossary's terms ("Add Bank"); it is a link to the page's URL with `?add=<kind>`, the other parameters kept. A page that creates several kinds shows one button reading "Add" that opens a menu of them (`DropdownMenu`), each a link reading "Add <Item>" ("Add Mortgage") to its own `?add=<kind>`. It is never disabled.
- **The Add drawer** (`AddDrawer`, `src/components/add-drawer.tsx`) is open while the URL reads `?add=<kind>` for its kind (`src/lib/add-param.ts` reads and writes the parameter). It comes from the right on every width (`DRAWER_LOOK_CLASS` over `BACKDROP_CLASS`): the screen's full height, 576px wide, the whole width on a phone; its title (`SECTION_TITLE_CLASS`, the dialog's name: "Add Bank") and a `muted` line saying what the item is, then the form, which scrolls inside the drawer, then a footer under a `rule` line, always in view, holding Cancel (secondary) and the submit button (primary, reading the title); with a third button (Add and add another) the submit button takes a row of its own on a phone, so none is cut off. As it opens, focus moves to the form's first field, or the one marked `data-autofocus` (a Manual transaction's Amount), and stays in the drawer; on a touch screen it goes to the drawer itself, so the keyboard does not rise at once. It slides in with the navigation motion and is simply there under reduced motion (`globals.css`).
- **Its form** is an `AddDrawerForm`: the fields (`TextField` and the other shadcn fields, a `FieldError` under them for the create's error) with a `gap-4` between them. While the create runs the fields and the submit button are disabled, so a second click sends nothing; on an error the drawer stays open with what was typed, a field's own error (the action's `fieldErrors`) under that field, which takes focus. What the page fixes (a Manual transaction's Account) is stated as text, never as a read-only input. A Manual transaction's amount takes no sign: Money out (the default) or Money in is chosen beside it, in a segmented control of radios; a sign typed all the same moves the choice. Editing one reads the same way. On success the form calls `useAddDrawer().finish` (`useCreateAction` wraps a create's server action to do so): the drawer closes, the page's status region announces "<Item> <name> added." and the page shows the item, selected where the page selects items.
- **Add and add another** (`canAddAnother`, Manual transactions only, for entering a batch): a secondary button left of the submit button, the default for Enter. The form, told by `isAddAnother`, starts afresh with what carries over (the date and the Account; `src/lib/manual-transactions/add-another.ts`), the cursor in Amount, and `useAddDrawer().announce` says "<Item> <name> added." in the drawer's own status region (the page behind a modal is hidden from assistive technology).
- **Closing**: Esc, a click on the dimmed page, a swipe to the right, Cancel and the browser's Back. Each drops `?add` and keeps the other parameters, and asks "Discard unsaved changes?" first when the form differs from how it opened (the unsaved-changes guard). Focus goes back to the Add button.
- **A missing prerequisite** (an Account with no Bank yet) is a `MissingPrerequisite` (`src/components/missing-prerequisite.tsx`), an `INFO_NOTICE_CLASS` notice in the drawer instead of the form, linking to the prerequisite's own Add drawer (`/banks?add=bank`); the footer then offers only Cancel.
- **An empty page** shows a one-line `muted` empty state ("No Banks yet. …") beside the Add button; no form opens on its own.

## Editing an item

An item is edited in the drawer it is added in (ADR-0058). Two forms stand on the page instead: a Transaction's classification and its Split.

- **The Edit button** (`EditButton`, `src/components/edit-button.tsx`) is a quiet button where the item is shown ("Edit Rule"), a link to the page's URL with `?edit=<kind>`. On the item's own page it is the header's `secondary` action (`isInHeader`), reading "Edit" and named in full ("Edit Flat in Carouge"). The item is the one the page has open (`?rule=`, the Transaction shown), so the URL names it once; where the page shows several of the kind (Pension's Holders), `&item=<id>` says which.
- **Unsaved edits are never lost silently.** A form outside a drawer (a Transaction's classification and Split) reports them with `useUnsavedDraft` inside an `UnsavedChangesGuard` (`src/components/unsaved-changes.tsx`), and every way out asks "Discard unsaved changes?": the browser's back and forward, the whole app bar, sign out included, and the links on the page. A link beside such a form is a `GuardedLink` (a `GoLink` is one already), and a move in code goes through `useGuardedPush`; one that only opens a drawer over the page asks nothing.
- **The Edit drawer** (`EditDrawer`, `src/components/edit-drawer.tsx`) stands beside it, drawn as the Add drawer is: same place, width, footer, closing and "Discard unsaved changes?". Its title is "Edit <Item>" and its submit button reads "Save".
- **Its form** is an `EditDrawerForm` holding the fields the item is added with, taken from one shared component (`RuleFields`, `ManualTransactionFields`), and saves through `useSaveAction`: the drawer closes, focus goes back to the Edit button, and the page's status region says "<Item> <name> saved."
- **Delete** stays beside the Edit button where the item's own view offers it (a Rule, a Transaction); otherwise it stands in the drawer, under a `rule` line below the fields (`deletion`), with the reason beside it when it is refused.
- **Over the Transaction drawer** the Edit drawer opens above it and closes back to it. `EditDrawer` draws itself inside the `<dialog>` it stands in, as everything outside a modal dialog is out of reach.
