/**
 * The design system's shared class names (docs/design-system.md). Pages name what an element
 * is (a page title, a primary button, a card) and take its look from here, so the style lives
 * in one place. Colours are design tokens (globals.css); never use raw palette classes.
 */

// Type -----------------------------------------------------------------------------------------

/** The page's one h1: the display face, kept compact so the page's content comes first. */
export const PAGE_TITLE_CLASS = 'font-display text-2xl leading-tight tracking-tight text-pretty';
/**
 * A section within a page (h2): a Bank in the Accounts list, a tile, the title of a detail panel.
 * The display face, one step down.
 */
export const SECTION_TITLE_CLASS = 'font-display text-lg leading-snug tracking-tight';
/**
 * A label heading a group inside a list, pane or table: the Pages menu's groups,
 * a Category type, a Payee initial, a detail pane's "Recent Transactions", a
 * table's column heads. Small and `muted`, in sentence case: never letter-spaced capitals,
 * never `faint` (too light for words).
 */
export const GROUP_LABEL_CLASS = 'text-xs font-medium text-muted';
/**
 * A number that is the point of its page, or one of its key figures, in the display face: one size
 * on every page, a step smaller on a phone. It wraps after its Currency only there, never cut.
 */
export const HEADLINE_AMOUNT_CLASS =
  'font-display text-xl leading-tight tracking-tight tabular-nums sm:text-3xl sm:whitespace-nowrap';
/** The label over such a number. */
export const FIGURE_LABEL_CLASS = 'text-sm text-ink-soft';
/**
 * A figure within a part of the page: the one a statement is about (Profit and loss's Profit) or a
 * tile's. A step under the headline amount, which leads the page (ADR-0047).
 */
export const STATEMENT_HEADLINE_CLASS =
  'font-display text-xl leading-tight tracking-tight tabular-nums sm:text-2xl';

// Surfaces -------------------------------------------------------------------------------------

/**
 * A container's surface (ADR-0027): an opaque `surface` fill inside a hairline `rule` border,
 * with no shadow and no glow. Cards, tiles and notices take this shape. Only floating layers
 * let the page through (FLOATING_CLASS).
 */
export const SURFACE_CLASS = 'border border-rule bg-surface';
/**
 * A floating layer above the page (a popover, a menu panel): `surface` that lets the blurred page
 * through (`floating-surface`), inside a firmer `rule-strong` edge. Pair it with a shadow. Under
 * reduced transparency, or without backdrop-filter, it is opaque (one rule in globals.css).
 */
export const FLOATING_CLASS = 'border border-rule-strong floating-surface';

/** A separate object on the page: a list, a detail panel. Use by role, not for every block. */
export const CARD_CLASS = `rounded-lg ${SURFACE_CLASS}`;
/**
 * A master / detail page's detail, split in two cards: the subject (its title, total, chart and
 * breakdown) and its recent Transactions. Side by side, 60 / 40, once the detail itself is wide
 * enough (64rem), stacked below that: its parent must be an `@container`.
 */
export const DETAIL_GRID_CLASS =
  'grid items-start gap-6 @5xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]';
/**
 * Every notice's shape, whatever its tone: one corner, one edge, one inset. It breaks a long word
 * (an item's name with no space), which would widen the page on a phone.
 */
const NOTICE_BASE = 'rounded-lg border px-3 py-2 text-sm wrap-anywhere';
/**
 * A notice that asks for attention (stale FX rates, a Balance snapshot mismatch): warning text
 * on the warning tint, inside a warning rule. Give the element `role="status"`, or `role="alert"`
 * when an action just raised it.
 */
export const WARNING_NOTICE_CLASS = `${NOTICE_BASE} border-warning-rule bg-warning-tint text-warning`;
/**
 * A quiet notice about the view's own state, which asks for nothing (all N on this page are
 * selected): soft ink on `sunken`, in a hairline rule. Not an alert: attention takes
 * WARNING_NOTICE_CLASS.
 */
export const INFO_NOTICE_CLASS = `${NOTICE_BASE} border-rule bg-sunken text-ink-soft`;
/**
 * A floating toolbar over the page's bottom edge while something is selected (the Transactions
 * list's and Unclassified's Bulk edit dock): ringed in the accent above a deep shadow, so it reads as a tool above the
 * page, not part of it.
 */
export const DOCK_CLASS =
  'rounded-lg border border-accent/60 floating-surface p-1.5 text-sm text-ink shadow-2xl';
/** The room a page leaves at its foot, so the dock never hides its last row: two rows tall on a phone. */
export const DOCK_ROOM_CLASS = 'pb-24 max-sm:pb-36';
/**
 * An action on DOCK_CLASS: ink text, a translucent ink fill on hover or while its popover is
 * open (`aria-expanded`), and the global accent-ink focus ring, which passes on the dock.
 */
export const DOCK_BUTTON_CLASS =
  'flex items-center gap-2 rounded-md px-3 py-1.5 font-medium pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center hover:bg-ink/10 aria-expanded:bg-ink/15 disabled:opacity-50';
/**
 * What every drawer looks like, whatever it holds (ADR-0058): opaque paper at the screen's right,
 * edged in the accent, with a deep shadow. The Add drawer wears it over `BACKDROP_CLASS`.
 */
export const DRAWER_LOOK_CLASS = 'border-l border-accent/50 bg-paper text-ink shadow-2xl';
/**
 * A side drawer over the page (the Transaction drawer, ADR-0024): a modal `<dialog>` the full
 * height of the screen at its right, the whole width on a phone. Opaque paper edged in the accent,
 * the page dimmed behind it; it slides in as it opens (`drawer-enter`, in `globals.css`).
 */
export const DRAWER_CLASS = `drawer-enter fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[46rem] ${DRAWER_LOOK_CLASS} p-0 backdrop:bg-paper/60`;
/**
 * A dialog over the page (the Critique prompt's preview): a modal `<dialog>` centred on the
 * screen, a floating layer (FLOATING_CLASS) with a deep shadow, the page dimmed behind it. It
 * never grows past the screen: its content scrolls inside it, and on a phone it spans the width
 * within the 16px gutters.
 */
export const DIALOG_CLASS = `fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-lg ${FLOATING_CLASS} p-5 text-ink shadow-2xl backdrop:bg-paper/60`;
/**
 * The search over everything (ADR-0055): a modal `<dialog>` near the top of the screen, a floating
 * layer as `DIALOG_CLASS` is, but of one height, so it doesn't jump as results come and go; its
 * list and its preview scroll inside it.
 */
export const SEARCH_DIALOG_CLASS = `fixed inset-x-0 top-[10dvh] mx-auto my-0 h-[min(34rem,80dvh)] w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-lg ${FLOATING_CLASS} p-0 text-ink shadow-2xl backdrop:bg-paper/60`;
/**
 * The dim behind a modal floating layer (a dialog, the Add drawer): the page shows through, darker,
 * and is not blurred. Drawn by `DIALOG_CLASS`'s `::backdrop` and the Add drawer's overlay.
 */
export const BACKDROP_CLASS = 'bg-paper/60';
/**
 * A tile grown over the page into its detail (an Account's tiles, ADR-0050): opaque,
 * unlike the bare tile it grows from, in a floating layer's firmer edge and deep shadow. Its corners are the tile's, set
 * inline (`TILE_RADIUS`) so they hold their shape while it grows.
 */
export const OPEN_TILE_CLASS =
  'flex max-h-full w-full max-w-5xl flex-col overflow-hidden border border-rule-strong bg-surface shadow-2xl';
/** `rounded-xl` in px, for an element whose growth is animated. */
export const TILE_RADIUS = 10;
/** A popover over the page: a menu or picker opened from a toolbar or the dock. */
export const POPOVER_CLASS = `rounded-lg ${FLOATING_CLASS} p-2 text-ink shadow-xl`;
/**
 * A tile of Analytics (its Cards, the insight and Recent transactions): a little rounder and
 * roomier than CARD_CLASS.
 */
export const TILE_CLASS = `rounded-xl ${SURFACE_CLASS} p-5`;
/**
 * A Card (loaded, loading or failed): TILE_CLASS that is also an inline-size container, so
 * what's inside lays out from the Card's own width (`@md:` etc.), not the window's. Only for
 * Cards: containment changes how an element sizes itself, so TILE_CLASS stays plain.
 */
export const CARD_TILE_CLASS = `${TILE_CLASS} @container`;

/**
 * A quiet block standing in for content still loading (a card's chart, a line of text): a
 * `rule` fill that pulses gently, still under reduced motion. Decorative: mark its container busy.
 */
export const PLACEHOLDER_CLASS = 'rounded-md bg-rule motion-safe:animate-pulse';

const BADGE_BASE = 'rounded-md px-2 py-0.5 text-xs font-medium';
/**
 * A short label beside a row's name (Missed, New), by tone: `warning` asks for attention,
 * `positive` says a goal is met (Target met), `info` is neutral status, `neutral` is a plain
 * fact: a Category, a Payee, a Tag, where a Transaction came from. Tones carry meaning, never decoration.
 */
export const BADGE_CLASS = {
  positive: `${BADGE_BASE} bg-positive-tint text-positive`,
  warning: `${BADGE_BASE} bg-warning-tint text-warning ring-1 ring-warning-rule ring-inset`,
  info: `${BADGE_BASE} bg-info-tint text-info`,
  neutral: `${BADGE_BASE} bg-sunken text-ink-soft`,
} as const;
export type BadgeTone = keyof typeof BADGE_CLASS;
/**
 * An Analytics Card's Period picker (GLOSSARY: Card Period), its native dropdown laid invisibly
 * over it, by state: `pinned` a badge-shaped chip naming the preset in the accent (the mark),
 * `following` a quiet calendar icon only, since following the page says nothing new. Both show
 * the dropdown's focus ring.
 */
const CARD_PERIOD_PICKER_BASE =
  'relative inline-flex max-w-full items-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink';
export const CARD_PERIOD_PICKER_CLASS = {
  pinned: `${CARD_PERIOD_PICKER_BASE} ${BADGE_BASE} gap-1 bg-accent-tint text-accent-ink`,
  following: `${CARD_PERIOD_PICKER_BASE} size-7 shrink-0 justify-center rounded-md text-muted hover:bg-sunken hover:text-ink`,
} as const;
/**
 * A segmented control: a few exclusive choices side by side in one thin `rule` frame (the Period
 * control's presets). `SEGMENT_CLASS` is one segment, by state: `on` (the chosen one,
 * `aria-current`) a solid ink segment under dark `on-ink` text; `off` quiet until
 * hovered. A segment that lays a native dropdown invisibly over itself shows its focus ring.
 */
export const SEGMENTED_CONTROL_CLASS =
  'flex min-h-8 items-center gap-0.5 rounded-lg border border-rule p-0.5';
const SEGMENT_BASE =
  'relative inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap tabular-nums has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink';
export const SEGMENT_CLASS = {
  on: `${SEGMENT_BASE} bg-ink text-on-ink`,
  off: `${SEGMENT_BASE} text-ink-soft hover:bg-sunken hover:text-ink`,
} as const;
/**
 * A page's tabs (an Account's Ledger and Manage), as links over a `rule` line: `TAB_CLASS` is one
 * tab, by state: `on` (the open one, `aria-current`) in `ink`, underlined in `accent-ink` as the
 * selection; `off` quiet `ink-soft` until hovered.
 */
export const TAB_LIST_CLASS = 'flex items-end gap-4 border-b border-rule';
const TAB_BASE = 'touch-target -mb-px border-b-2 px-0.5 pb-2 text-sm font-medium';
export const TAB_CLASS = {
  on: `${TAB_BASE} border-accent-ink text-ink`,
  off: `${TAB_BASE} border-transparent text-ink-soft hover:border-rule-strong hover:text-ink`,
} as const;
/**
 * An active filter as a chip that removes it (the Transactions toolbar): its label and a ×, in
 * the accent since it marks a choice, turning quiet on hover as the hint it goes on a click.
 */
export const FILTER_CHIP_CLASS = `touch-target rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 bg-accent-tint text-accent-ink hover:bg-sunken hover:text-ink`;
/**
 * A title with something beside it (an Analytics Card's Period mark and dropdown): the title on
 * the left, the aside on the right, wrapping onto two lines when narrow. `TitleRow` draws it.
 */
export const TITLE_ROW_CLASS = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1';

// Fields ---------------------------------------------------------------------------------------

/**
 * A form control's look (`Input`, `Textarea`, `SelectTrigger` in `src/components/ui/`): solid
 * `surface` in a control border, `negative` while it is invalid. Every control takes one height
 * (`min-h-8`, a button's own, 44px on a touch screen), so a select or a date input beside a text
 * input lines up.
 */
export const INPUT_CLASS =
  'min-h-8 pointer-coarse:min-h-11 rounded-md border border-rule-strong bg-surface px-3 py-1 text-sm text-ink placeholder:text-muted aria-invalid:border-negative disabled:cursor-not-allowed disabled:text-faint disabled:placeholder:text-faint';

/**
 * A native checkbox drawn as `Checkbox` (`src/components/ui/`) is, where a list needs the browser's
 * own: the row checkboxes, whose click tells shift for a range. Its tick is in `globals.css`.
 */
export const NATIVE_CHECKBOX_CLASS =
  'native-checkbox size-4 shrink-0 cursor-pointer appearance-none rounded-sm border border-rule-strong bg-surface checked:border-accent-ink checked:bg-accent-ink indeterminate:border-accent-ink indeterminate:bg-accent-ink';

// Buttons --------------------------------------------------------------------------------------

/*
 * What an action does decides its look, never the page it is on (docs/design-system.md, Buttons
 * and links). Two heights, borders included: 32px on the page, 28px inside a card, row or toolbar.
 * On a touch screen (ADR-0034) the first grows to 44px, as the fields beside it do; the second keeps
 * its size, for the row it stands in, and takes a 44px hit area.
 */
const BUTTON_BASE =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border font-medium';
const PAGE_BUTTON = `${BUTTON_BASE} min-h-8 px-3 py-1 text-sm pointer-coarse:min-h-11`;
const ROW_BUTTON = `${BUTTON_BASE} touch-target min-h-7 px-2 py-0.5`;

/** The page's main action, one per view where possible: a near-white ink fill under dark `paper` text. */
export const PRIMARY_BUTTON_CLASS = `${PAGE_BUTTON} border-transparent bg-ink text-paper hover:bg-ink-hover disabled:opacity-50`;
/**
 * A master list's row (Categories, Rules, Tags, Payees, Accounts): the selected one in the
 * accent, as the Pages menu's current link is (an `accent-tint` fill under `ink` text, ADR-0044), the
 * others `sunken` on hover. Quiet text in a row is `muted`, which reads on `accent-tint` too.
 */
export const LIST_ITEM_CLASS = {
  selected: 'bg-accent-tint text-ink',
  idle: 'hover:bg-sunken',
} as const;
/** Any other action; also links styled as buttons. */
export const SECONDARY_BUTTON_CLASS = `${PAGE_BUTTON} border-rule-strong bg-surface text-ink hover:bg-sunken disabled:opacity-40`;
/** The compact secondary button of dense lists and rows. */
export const SMALL_BUTTON_CLASS = `${ROW_BUTTON} border-rule-strong bg-surface text-xs text-ink hover:bg-sunken disabled:opacity-40`;
/** A quiet action inside a card's head, a row or a toolbar: Edit, Close, Move, Clear. */
export const GHOST_BUTTON_CLASS = `${ROW_BUTTON} border-transparent text-sm text-ink-soft hover:bg-sunken hover:text-ink disabled:opacity-30`;
/**
 * A link that stands alone: going deeper or back (`GoLink` and `BackLink` in `links.tsx` draw its
 * arrow), a jump within the page, a step (Previous / Next on a Transaction detail). Soft ink,
 * underlined on hover. `STEP_LINK_DISABLED_CLASS` is a step at an end, not a link: faint.
 */
export const GO_LINK_CLASS =
  'touch-target inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:underline';
export const STEP_LINK_DISABLED_CLASS =
  'inline-flex items-center gap-1.5 text-sm font-medium text-faint';
/**
 * A radio button's label in a list of choices. On a touch screen its own height is the 44px
 * target: a `touch-target` overlay would reach the choice above or below (ADR-0034).
 */
export const CHOICE_LABEL_CLASS =
  'flex items-baseline gap-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:items-center';
/** A checkbox and the words naming it, one label: 44px tall on a touch screen, for the same reason. */
export const CHECK_LABEL_CLASS = 'flex items-center gap-2 text-sm pointer-coarse:min-h-11';
/** A keyboard shortcut's hint beside the control it triggers (`j`, `k`): a small key cap. */
export const KEY_HINT_CLASS =
  'rounded-md border border-rule bg-sunken px-1 font-mono text-xs leading-4 font-normal text-muted';
/**
 * A link within a sentence, a notice or a line of facts: always underlined, in the colour and size
 * of the words around it.
 */
export const TEXT_LINK_CLASS = 'cursor-pointer underline hover:no-underline';
/** A button that reads as such a link (Select all N matching). */
export const LINK_BUTTON_CLASS = `touch-target font-medium text-ink ${TEXT_LINK_CLASS}`;
/**
 * The name in a row that opens it: a row of its own look, so the underline shows on hover only.
 * Not for a link among words, which would not look like one.
 */
export const ROW_LINK_CLASS = 'hover:underline';
/** The same for a name inside the row or tile that is the link, which wears `group`. */
export const ROW_LINK_IN_GROUP_CLASS = 'group-hover:underline';
/**
 * Destructive actions: delete, remove. A quiet button in `negative`, never a fill or an edge, so it
 * reads neither as the main action nor as a safe one.
 */
export const DANGER_BUTTON_CLASS = `${ROW_BUTTON} border-transparent text-sm text-negative hover:bg-negative-tint disabled:opacity-40`;
const ICON_BUTTON_BASE =
  'touch-target inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md';
/**
 * An icon-only button of a dense row, 28px square, named by its `aria-label`: `quiet` for Edit,
 * `danger` for Delete, in the negative colour.
 */
export const ICON_BUTTON_CLASS = {
  quiet: `${ICON_BUTTON_BASE} text-ink-soft hover:bg-sunken hover:text-ink`,
  danger: `${ICON_BUTTON_BASE} text-negative hover:bg-negative-tint`,
} as const;

/** A form on a page (Settings): as wide as in the Add drawer, 576px. Data takes the full width. */
export const FORM_WIDTH_CLASS = 'max-w-xl';
