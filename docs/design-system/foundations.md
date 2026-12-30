# Foundations

The tokens and the rules under every page. Start from [the design guide](../design-system.md).

## Tokens

Values live in `src/app/globals.css` only; every token has one value, as the app is dark only (ADR-0017).

| Token | Role |
| --- | --- |
| `paper` | Page background: the graphite every page, and the app bar, sits on, with nothing drawn behind it (ADR-0027). |
| `surface` | Cards, inputs, menus: anything that sits on the page, a step lighter than it. Containers show it opaque; floating layers show it translucent, and opaque under the fallback. |
| `pressed` | A control held down: a step past its `sunken` hover. |
| `sunken` | Hover (a list row's included), tracks, quiet fills; the quiet notice's fill. A selected list row is `accent-tint` instead (`LIST_ITEM_CLASS`, ADR-0044). |
| `rule` / `rule-strong` | Dividers and card borders / control borders. |
| `ink` | Text (near-white), and the primary button's fill. `ink-hover` is the primary button's hover. |
| `ink-soft` | Tertiary headings and quiet controls. |
| `muted` | Secondary text: labels, hints, metadata, input placeholders. The lightest colour for words. |
| `faint` | Disabled controls and decorative marks only (too light for words: 3:1 on `surface`). An empty list's sentence, a count, a date, an archived row or an input's placeholder is words, so it takes `muted`. |
| `accent` | The accent's fill (a desaturated blue, `oklch(0.72 0.12 250)`): the point of a chart, a playhead, a dot that marks what is new. Never decoration: the brand mark is monochrome. |
| `accent-ink` | The accent for text on `accent-tint`, the focus ring and controls such as a ticked checkbox. Never a link, which keeps its text's colour under an underline. AA on `paper`, `surface`, `sunken` and `accent-tint`. |
| `accent-tint` | Selected navigation (the Pages menu's and the app bar's current link), a master list's selected row (ADR-0044), highlighted rows. |
| `ramp-1` … `ramp-5` | The ramp: five flat steps of a teal slate, light (`ramp-1`) to deep (`ramp-5`): a lightness scale at low chroma, each clearly apart from the accent (at least ΔE 15, CIEDE2000, from `accent` and `accent-ink`, checked by `design-tokens.test.ts`) so a ramp mark never reads as a state. The marks of Analytics' Cards, the heatmap and the sparklines (see Rules). `bg-ramp-*` is a flat step; the ramp's gradients (light → deep, fills only) live in `RAMP_FILLS` (`src/lib/color/ramp-fills.ts`, see Rules). |
| `ramp-below` | The ramp's other side: a clay (`oklch(0.64 0.05 50)`) as quiet as the teal, used where a drawing has two sides, for the lower one: a Category below its own average in Categories per interval's heatmap, and on Financial health a month below zero, what lowered Net worth and a Category that fell (the teal is the other side). Neither a state nor the accent: at least ΔE 15 from `accent`, `accent-ink`, every status colour and every ramp step, and at least ΔE 15 from `ramp-3` under simulated protan, deutan and tritan vision, so above and below never merge (`design-tokens.test.ts`). |
| `on-ramp` | White: text on the ramp's deep steps. |
| `on-ink` | Page-coloured text on an `ink` fill (it reads `paper`, so the value lives once): the segmented control's on segment. A button on `ink` takes `PRIMARY_BUTTON_CLASS` instead. |
| `positive`, `negative`, `warning`, `info` (+ `-tint`, `warning-rule`) | Meaning only: income and success, expense and errors, attention, neutral status. Never decoration. In a chart `warning` fills only what is still Unclassified, never a Category or a series: Spending by Category's Unclassified ring part (`warning-tint` edged in `warning`) and the shades of Categories per interval's Unclassified rows (its warning scale; see Charts). A Transaction's money in is `positive` and its money out stays in `ink` (ADR-0036, ADR-0059); a chart of money in and out may fill money in with it (an Account's). Readable, not fluorescent (ADR-0028): `positive` a soft green and `negative` a muted coral red, so a gain or a loss is stated, not shouted; `warning` an amber kept well apart from the accent so attention never reads as a link or a selection; `info` a grey lavender. All pass AA on `surface` and on their tints. |

`src/lib/color/design-tokens.test.ts` checks every token text pair, each heatmap level's number and white text on the ramp's deep steps for AA, that every ramp step and chart series stays clearly apart from the accent, and that every colour, written in OKLCH, is inside sRGB's gamut.

## Colour

- **One accent.** The desaturated blue accent marks what is selected, focused or the point of a chart (as `accent-ink` for text, rings and controls). Amber is no longer an accent anywhere. Status colours carry meaning and stay apart from it. The ramp is atmosphere, not a second accent: it never marks a state, and it appears only where a drawing compares sizes: Analytics' Cards (their marks, the insight's bars), an Account's tiles (ADR-0050), a Bank's blocks, a Mortgage's layers and Financial health's charts. The other pages draw in neutral `ink-soft`. Its steps are kept clearly apart from the accent, so the marks drawn in `ramp-1` (a sparkline's line, the heatmap's running-period outline) never read as selected.
- **Status colours carry meaning only.** See `positive`, `negative`, `warning` and `info` above.

## Space

Seven steps, and no others (ADR-0064): `src/components/design-scale.test.ts` refuses the rest.

| Step | Use |
| --- | --- |
| 4px (`1`) | A name and the line under it; segments; the padding inside a dense control |
| 8px (`2`) | An icon and its words; controls side by side; a figure and its change |
| 12px (`3`) | A title and its content; a table's cell; a control's sides |
| 16px (`4`) | A container's inset; fields in a form; the page's gutter on a phone |
| 24px (`6`) | Sections; columns; a drawer's or a dialog's inset; the page's gutter |
| 32px (`8`) | Columns with no edge between them |
| 48px (`12`) | Headroom over a chart; the end of a drawer |

`px` is a hairline between a drawing's marks. A component's own size (`size-7`, `h-8`) is not a space. A room that has to be computed is a utility named for it in `globals.css` (`dock-room`, `drawer-foot`, `recurring-indent`).

## Type

One face, Archivo (`src/app/fonts/Archivo.woff2`, self-hosted with `next/font/local`; ADR-0029). `font-display` is Archivo at 87.5% width and medium weight, for page titles, section titles and headline amounts; the default sans is Archivo at full width for everything else. Weights: 400 for text, 500 (`font-medium`) for labels and display, 600 (`font-semibold`) for emphasis. Figures that line up use `tabular-nums`, which also slashes the zero (one rule in `globals.css`); do not add `slashed-zero` by hand, and do not use `tabular-nums` on prose.

- **Display with restraint.** The narrowed display width for titles and headline amounts only; labels, tables and controls stay at full width.
- **One scale.** Six sizes, each with its leading and tracking, so a size is one class and never takes a `leading-*` or `tracking-*` (ADR-0064):

| Size | Leading | Weight | Use |
| --- | --- | --- | --- |
| `text-xs` 12px | 16px | 400, 500 for a label | Labels, metadata, badges, chart text |
| `text-sm` 14px | 20px | 400, 500 for a name or a control | Body, controls, table figures |
| `text-lg` 18px | 24px | 500, display | Section titles |
| `text-xl` 20px | 24px | 500, display | The main figure on a phone |
| `text-2xl` 24px | 32px | 500, display | Page titles, a figure within a part |
| `text-3xl` 30px | 36px | 500, display | The main figure |

- **Titles stay compact** (24px, 18px; the headline amount 30px): the page's content, not its heading, comes first.
- **Words in sentence case.** Labels and group names read as plain words, without letter-spaced capitals.

## Corners

One small scale of three steps, each with its role, and no others (`globals.css` clears Tailwind's own, so `rounded-2xl` or `rounded-3xl` draws nothing): `rounded-sm` 4px for a chart's marks, swatches and what sits inside a control (a segment); `rounded-md` 6px for controls, buttons, badges, a small logo plate, and hovered rows and cells; `rounded-lg` 8px for floating layers (popovers, menus, the dock, tooltips), cards, tiles and a logo plate. Keep `rounded-full` for things that are round by nature: dots, pills, toggles, progress tracks.

## Surfaces

- **Containers are opaque**: cards, lists, detail panels, Analytics' tiles (the insight tile included, in its deep ramp step), notices, and the app bar each take an opaque fill inside a hairline `rule` border, with no shadow and no glow. Hierarchy comes from type, size and spacing, never from lighting a box.
- **Only floating layers let the page through**: the Bulk edit dock, popovers and menu panels (`FLOATING_CLASS`: translucent `surface` that blurs the page, inside a `rule-strong` edge, with a shadow), and a drawer's or dialog's backdrop, which dims the page (`paper/60`). A drawer itself is opaque.
- **Two elevations** (ADR-0064): `shadow-float` for what opens beside its trigger (a menu, a popover, a tooltip, the dock), `shadow-modal` for what takes the page over (a dialog, a drawer, a tile grown open).
- **Solid.** Inputs, table rows, badges and buttons are solid; the Transactions list's rows carry their own `surface` fill so the dense list stays crisp.
- **Nothing behind the page.** Nothing is drawn behind the page: the graphite is the graphite.
- **Reduced transparency.** Under `prefers-reduced-transparency: reduce`, or where `backdrop-filter` is unsupported, every floating layer's fill is opaque and nothing blurs. One global rule in `globals.css` does it, like reduced motion's, by resetting `--float-opacity` and `--float-blur`. AA is measured against this opaque fallback, the conservative reference, since what shows through a floating layer varies.

## States

| State | A button or a segment |
| --- | --- |
| Hover | `sunken` (`ink-hover` on the primary) |
| Pressed | `pressed` (`ink-soft` on the primary) |
| Selected | `accent-tint`; `ink` for a segment |
| Disabled | 40% opacity |
| Focus | The global `accent-ink` outline |

Colour changes over 120ms (`--motion-duration-state`). A switch that is on is `ink-soft`, not the accent: on is its resting state.

## Icons

One set (`Icon`, `src/components/app-shell/icon.tsx`): open strokes on a 24px grid, round ends, no fill, `currentColor`. 16px beside words or alone in a button; 12px (`size-3`) for a chevron or a mark inside a control. The stroke is 1.25px at either size. No icon is drawn in a page.

## Focus and touch

- **Focus.** Every interactive element shows the global `accent-ink` outline from `globals.css`, which passes on the page, cards and the dock; keep it visible.
- **Touch targets (ADR-0034).** On a touch screen (`pointer: coarse`) every control offers at least a 44px target without moving the layout a mouse reads.
- **The primitives carry it.** Buttons keep one size on every screen (ADR-0060): 32px on the page, level with the Period selector, and 28px in a row, with an invisible 44px hit area on a touch screen. So do a select, an icon button, a tab, a filter chip and a `LINK_BUTTON_CLASS`. A field to type in (`INPUT_CLASS`) is 32px beside them; it can draw no hit area, but a tap on its label reaches it too. Never grow a button for touch. A list's options and a menu's items grow their padding, and a fold's toggle is 44px tall (`globals.css`). A page adds nothing to any of them.
- **A link of its own look** that draws nothing after itself wears `touch-target` (`globals.css`), an invisible `::after` at least 44px square centred on it (the Period segments, the Drill-down figures through `FIGURE_LINK_CLASS`, the change lines, the step links through `GO_LINK_CLASS`, the Key figures' amounts).
- **Native selects and stacked rows.** A native select laid over its trigger grows its own inset (`pointer-coarse:-inset-*`, the Card Period and More); rows stacked one under another, whose hit areas would overlap, grow their own padding instead (a choice through `CHOICE_LABEL_CLASS`, a checkbox and its words through `CHECK_LABEL_CLASS`, the ring's list, the Banks' key, View all, and a Bulk edit list's checkboxes, whose label fills its cell to the row's full height with the box in the middle, since a browser snaps a tap to the nearest box). Icon buttons side by side stand further apart (`pointer-coarse:gap-4`). The Rules flow, placed in pixels, asks `useIsTouch`.
- **In a table's row**, figures and links stand too close for 44px and reach at least 24px (WCAG 2.2 AA): several links in a row wear `DATA_LINK_CLASS`, and the Totals and Averages grow to 30px tall. What a chart draws takes the size its amount gives it.
- **What checks it.** `e2e/touch.spec.ts` measures every control of every page on a phone.

## Motion

- **Navigations (ADR-0012).** Route navigations animate with View Transitions (ADR-0012). `--motion-duration-nav` (250ms) and `--motion-ease-nav` (`cubic-bezier(0.16, 1, 0.3, 1)`) are plain CSS variables on `:root` in `globals.css`, not utilities, and are the defaults of every `::view-transition-group/old/new(*)`. A page names the elements that move with React's `<ViewTransition>`; an override of the duration or easing uses these tokens.
- **Forward and back.** A list or detail page goes in `NavTransition` (`src/components/nav-transition.tsx`), and a link between them carries `transitionTypes={NAV_FORWARD}` going deeper, and the trail's links `{NAV_BACK}` going back up, so it slides (`.nav-forward` / `.nav-back`).
- **Sideways is instant.** Sideways navigation, such as the Pages menu, an item's menu, tabs or the period control, carries no type and stays instant: the page crossfades only in a transition with a type (`nav-forward`, `nav-back`, `transaction-morph`). The app bar is its own still group (`app-bar`), above a sliding page.
- **Reduced motion.** Under reduced motion every view transition is instant: one global rule sets `animation: none` on its pseudo-elements (checked by `e2e/view-transitions.spec.ts`).
- **Within a page.** A tile that grows into its detail, and a chart or an amount going from one Period to the next, move with the `motion` library under `<MotionConfig reducedMotion="user">` (ADR-0050); a value it animates that is not a transform (an SVG path) takes a zero duration under `useReducedMotion`. Nothing animates as a page loads.
- **Everything else.** Any other animation or transform transition carries `motion-safe:` or `motion-reduce:animate-none` / `motion-reduce:transition-none` in the same class string; colour and opacity transitions are exempt.

## Breakpoints

- **The page** lays out by the window, with Tailwind's screen breakpoints (`sm` 40rem, `md` 48rem, `lg` 64rem): Analytics' three columns from `xl` (80rem: narrower, the aside's names and dates would be cut; Profit and loss across two with the insight under it, its aside in the third, then the Cards across all three: Spending by Category beside Income vs. expense, then Profit per interval, then the EUR FX rate, its figures beside its line; ADR-0031, ADR-0047), one column below, the aside's two sections abreast from `md`.
- **Inside a Card** everything lays out by the Card's own width instead, with Tailwind's default container breakpoints on `CARD_TILE_CLASS` (`@2xs` 18rem, `@xs` 20rem, `@sm` 24rem, `@md` 28rem, `@lg` 32rem, `@2xl` 42rem; no custom container tokens until a Card needs a width they lack), so the same Card reads the same wherever it is equally wide.
- **What a width changes.** Width changes only layout and text size, never the Card's mark or which items it shows. A ring Card's list sits below the ring under `@lg` and beside it from `@lg`. A Card's facts are one column below `@2xs`, two from `@2xs` and three from `@2xl`. A bars Card's bars sit closer together below `@xs`. The heatmap and a line flow's areas do not change with width; Profit per interval's facts under its table stack under `@md` and stand in one row from `@md`.

## Kept on purpose

A few things look like exceptions and are not: the pivot table's full-screen view portals to `<body>`, so no ancestor (a transform, a blur, a clip) can ever hold a `fixed` child to itself instead of the screen; chart legends and their labels are in `muted`, like all chart text, never in a series colour; and a missing value is a `muted` "—", never `faint`, so it still reads.
