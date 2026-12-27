---
status: accepted (ADR-0060: the target never grows the button)
---

# Analytics adapts to touch and to the keyboard without changing what a mouse sees

The Analytics critique counted 144 Tab stops on the page and, on a phone, Period segments 24px tall, Card Period triggers 28px square, legend rows 32px and statement amounts 15px. After the earlier steps removed two Cards, 104 stops were left, 57 of them in Profit per interval's table.

- **On a touch screen every control offers at least 44px**, the platforms' own guidance, without moving the dense layout a mouse reads. A link or button wears `touch-target`, an invisible `::after` at least 44px square centred on it, active only under `pointer: coarse`. A native select laid over its trigger can't take taps through a pseudo-element, so it grows its own inset. Rows stacked one under another, whose pseudo-elements would overlap their neighbours, grow their padding instead.
- **A table's figures reach 24px, not 44px**: WCAG 2.2 AA's target size. Its cells stand 4px apart; a 44px target would cover the next row's, and doubling the cells would undo the table's point, every month at a glance.
- **Profit per interval's table is one Tab stop with a roving focus**: Tab enters at the figure last focused, the arrow keys walk the cells (skipping empty ones), Home and End go to the row's ends, with Ctrl to the table's, and Tab leaves. The page went from 104 Tab stops to 45 at 1440px wide.

## Considered Options

- **Make the table an ARIA grid.** Rejected for now: it would change every cell's role for assistive technology and the specs that find the table by its role; a table of links with a roving focus and a described hint keeps both.
- **Larger segments and rows for everyone.** Rejected: a mouse doesn't need them, and the page's density is part of what makes it an instrument.
- **Skip links to each section.** Not added: with 45 Tab stops and every section a landmark with its own heading, a screen reader's heading and landmark navigation already does it.

## Consequences

- Categories per interval's table, a tree with sticky headers, keeps its links in the Tab order for now: it is its own page, and its rows open and scroll differently.
- Every new small control on a touch screen needs `touch-target` or its own size; the e2e check on a phone measures every control on Analytics.
