---
status: accepted (supersedes ADR-0017's palette: its cyan accent, sky blue → violet ramp, neon status colours and neon-first chart order)
---

# The palette is calibrated, in OKLCH

ADR-0027 took away the glass and the glows. The palette stayed: a cyan-400 accent, a sky blue → violet ramp, neon lime and pink-red for gain and loss, and a chart order that led with its loudest hues. That is the generic "AI dashboard" look, and it contradicts the brand (sharp, precise, analytical: an instrument, not a show). Neon status colours also shout every amount on a page full of amounts. So the palette is re-derived in OKLCH, where lightness and chroma move independently and predictably, and the tokens are written in it.

- **One accent**: a desaturated blue, `oklch(0.72 0.12 250)` (`accent`), with `accent-ink` a step lighter for text, links and the focus ring. It is still the only colour that marks selection, focus and a chart's point. It is the most saturated blue on screen, so it is found without a glow.
- **Neutrals** tinted toward the accent's hue (250) at chroma 0.014–0.022: a cool graphite instead of navy.
- **Status colours** stay readable and stop being fluorescent: `positive` a soft green, `negative` a muted coral red, `warning` an amber, `info` a grey lavender, at chroma 0.08–0.13. Each tint is the same hue, deep and nearly grey.
- **The ramp** is a teal-slate lightness scale (L 0.86 → 0.43, hue 200 → 228, chroma ≈ 0.05) instead of sky blue → violet. It is still atmosphere that never marks a state, and every step stays ΔE ≥ 15 from the accent.
- **`CHART_PALETTE`** is eight calm hues (jade, sand, periwinkle, sage, rose, stone, terracotta, plum) at the same chroma as the rest. They go round the wheel, alternating light and deep, so no hue leads by being loudest.
- **The brand mark** loses its accent underline. Its rule is drawn in `paper`, like the F, because the accent never decorates.

## Considered Options

- **Keep the hues and only lower their chroma.** Rejected: a dimmer cyan with a dimmer sky → violet ramp is still the AI gradient, only greyer, and the ramp would sit even closer to the accent.
- **A warm accent (brass or amber).** Rejected: it collides with `warning` and makes attention read as selection.
- **Keep hex values, picked by eye.** Rejected: OKLCH makes each relationship explicit (one hue for the neutrals and the accent, a lightness scale for the ramp, matched chroma for the series), so a retune changes one number with a known effect.

## Consequences

- `globals.css` writes every colour token as `oklch()`. `parseColor` (`src/lib/color/contrast.ts`) reads `oklch()` and converts it to sRGB, so `design-tokens.test.ts` still checks the values the stylesheet declares. A new check requires every token and series hue to be inside sRGB's gamut: out of gamut, a browser would gamut-map the colour and show one the test never measured.
- `design-tokens.test.ts` stays the guardrail: AA for every text pair, heatmap level and the focus ring; ΔE ≥ 15 between the ramp and the accent; ΔE ≥ 8 between neighbouring series under protan, deutan and tritan simulation. New checks also hold every series ΔE ≥ 15 from the accent and from every ramp step, so no series reads as selected and the two orders never blur.
- `e2e/design-system.spec.ts` changes only a comment: it names no values and reads the computed colours through a canvas, which takes any colour syntax.
- ADR-0017's dark-only theme and its One-accent rule stand. Only the values change.
