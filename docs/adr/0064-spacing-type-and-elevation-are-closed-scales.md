---
status: accepted
---

# Spacing, type and elevation are closed scales

Colours and corners were closed scales: a page could only take a step of them. Spacing, type and shadows were not. An audit found 212 spaces off the 4px grid's main steps (2, 6, 10, 14, 20, 28, 40px and more), containers inset by 12, 16 or 20px according to the page, titles and figures whose leading was typed beside their size, three Tailwind shadows for two kinds of layer, and controls that answered a hover but not a press. Drawings also stood 2 to 4px off the page's margin (the Banks' blocks, the Payees' map).

We decided that these are closed scales too, and that a test keeps them closed.

- **Space**: 4, 8, 12, 16, 24, 32 and 48px. `px` stays, for the hairline between a drawing's marks. A room that must be computed (the dock's, a drawer's foot, what stands under a Recurring payment's name) is a named utility in `globals.css`, not a number in a page.
- **Insets**: a container on the page 16px, a layer that takes the page over 24px (16px on a phone), a table's cell 12px. 24px between a page's sections, Analytics included.
- **Type**: six sizes, 12/16, 14/20, 18/24, 20/24, 24/32 and 30/36, each carrying its leading and tracking. 16px is gone.
- **Corners**: three steps. The tile's 10px went, so a tile is a card.
- **Elevation**: `float` for what opens beside its trigger, `modal` for what takes the page over. Nothing on the page casts a shadow (ADR-0027).
- **States**: every button has a pressed fill one step past its hover, one disabled opacity and one 120ms colour transition.
- **Icons**: 16px, or 12px inside a control, in one 1.25px stroke that does not scale.

The same audit took out what said a thing twice.

- Profit and loss no longer opens with its Profit: the statement's own Profit row, in bold, has the amount and its change. This replaces the headline of ADR-0047.
- Unclassified's "Select all N" button is gone: the header's checkbox ticks the group, and the dock offers the whole of a longer one.
- "Partial" on Financial health's register is amber text, not a boxed badge. It marked most rows and outweighed the figures.
- A Recurring payment's switch is `ink-soft` when on. On is its resting state, and the accent marks what is chosen (ADR-0044).
- What explains the Accounts page's total, and when FX rates were fetched, stand at the page's foot.
- Settings has no menu while it has one section.

## Considered Options

- **A new look.** Rejected: the graphite, the one accent and Archivo suit long desk sessions over figures. What was wrong was how unevenly they were applied.
- **Redefine Tailwind's spacing scale so other steps draw nothing.** Rejected: `size-7` or `h-10` are a component's own size, share that scale and are legitimate. A test can tell a space from a size.
- **Keep 6px for the gap between an icon and its words.** Rejected: one exception is how the 212 began.

## Consequences

- `src/components/design-scale.test.ts` reads the sources and names the file and line of any space, size, leading, corner or shadow off its scale.
- A figure that needs a new step changes the scale, here and in `globals.css`, for every page.
