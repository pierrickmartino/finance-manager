---
status: accepted (replaces Inter and Inter Tight, chosen with the first design system)
---

# Archivo, with tabular figures and a slashed zero

ADR-0027 and ADR-0028 removed the glass and the neon. The type stayed: Inter for everything, Inter Tight for display. Inter on a dark page is the default look of generated dashboards, and it says nothing about this app, whose content is figures. The face should be chosen for its numerals: tabular figures that line up in a column, and a slashed zero so 0 never reads as O in an amount, a date or a count.

- **One face, Archivo** (Omnibus-Type, SIL Open Font License), a grotesque from the 19th-century American tradition, drawn for both text and display. Its figures are firm and plain, and its tabular figures keep a normal-width period, so `9'800.00` does not open gaps around the decimal point.
- **The pairing is a width, not a second family.** Text is set at 100% width; display (page titles, section titles, headline amounts) at 87.5%, through the `wdth` axis of the same file (`--font-display--font-variation-settings` in `globals.css`). Headline amounts get taller, tighter figures and titles get a measured voice, while labels, tables and controls keep the open text width.
- **Display is set in medium** (a `components`-layer rule on `.font-display`). Inter Tight was loaded only in 500 and 600, so display text was already medium; the narrower face needs that stem weight on the dark page. An explicit weight utility still wins.
- **Wherever figures are tabular, the zero is slashed.** One rule in `globals.css` sets Tailwind's `--tw-slashed-zero` on `.tabular-nums`, so every figure that lines up gets it without a second class. Zeros in prose stay plain.
- **Self-hosted** with `next/font/local`, as one variable WOFF2 (`src/app/fonts/Archivo.woff2`, about 98 KB): weight 400–700, width 87.5–100%, Latin and Latin Extended, every OpenType feature kept. next/font generates the metric-matched Arial fallback and uses `font-display: swap`.

## Considered Options

The candidates were Google Fonts families outside the over-used list, measured on the full font files (google/fonts) and rendered on the app's surfaces:

- **Keep Inter, add the slashed zero.** Rejected: it keeps the generic look this ADR exists to change.
- **Schibsted Grotesk.** Rejected: its `zero` feature does not reach its tabular zero, and its tabular period is very wide (`9'800 . 00`).
- **Reddit Sans.** Rejected: `zero` does not reach its tabular zero either, and it reads as an Inter lookalike.
- **Red Hat Text with Red Hat Display.** Rejected: its tabular figures switch to a monospaced, slanted-looking design that clashes with the text, and the faces carry another company's brand.
- **Public Sans, Mona Sans, Onest, Golos, Sofia Sans, Figtree, Manrope and others.** Rejected: no `zero` feature at all.
- **Two different grotesques, or a serif for display.** Rejected: two similar sans faces blur rather than contrast, and a display serif is a voice for reading, not for an instrument.
- **`next/font/google`.** Rejected: the files Google Fonts serves drop `zero` and every `ss`/`cv` feature, Inter's included. A slashed zero can only come from a self-hosted full file.

## Consequences

- `src/app/fonts/font-features.test.ts` reads the shipped WOFF2 and fails if it loses `tnum`, `zero` or the `wdth` axis (for example if it is swapped for a Google-served copy). It also checks the two stylesheet rules above.
- Updating Archivo means re-cutting the file from the google/fonts repository's `ofl/archivo/Archivo[wdth,wght].ttf`, limited to the axes above (fontTools `varLib.instancer`, then `pyftsubset` with `--layout-features='*' --flavor=woff2`).
- Italics are not loaded: the one italic in the app (an unnamed Rule group) is synthesised by the browser.
