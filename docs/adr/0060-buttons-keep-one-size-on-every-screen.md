---
status: accepted
---

# Buttons keep one size on every screen

ADR-0034 asked for a 44px target on a touch screen without moving the layout. When the target moved into the primitives, page buttons and fields were drawn 44px tall there. On a phone they then towered over the Period selector, which had kept its 32px and taken an invisible hit area, and a title row or a toolbar held controls of two heights.

We decided that a button is drawn at one size whatever the screen, and that the Period selector sets it.

- **A page button is 32px tall**, as the Period selector is, with a mouse and with a finger. A button in a row stays 28px.
- **The 44px target stays, invisible.** Every button wears `touch-target`, as the Period's segments do. A select, a pager's page and a dock's action do too.
- **A field is 32px** beside them, so a toolbar lines up. A browser draws no pseudo-element on a text field, so its target is its own 32px, over WCAG 2.2 AA's 24px, and its label.
- **Lists still grow.** The items of a menu, the options of a list, the days of the calendar and stacked rows take more padding on a touch screen: their hit areas would overlap. The app bar's buttons keep their 44px squares, which draw no box.

## Considered Options

- **Grow the Period selector to 44px too.** Rejected: the header and the toolbar would take a third more of a phone's height, on pages whose density is the point.
- **Drop the 44px target.** Rejected: it costs nothing to see, and small buttons are easy to miss.

## Consequences

- Hit areas of buttons on two wrapped lines, 8px apart, overlap by 4px: the later one takes a tap there.
- `e2e/touch.spec.ts` checks both: the target of every control, and that buttons and fields are as tall as the Period selector.
