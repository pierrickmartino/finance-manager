---
status: accepted
---

# Categories per interval shades each Category against its own average

The Categories per interval critique (issue #405, F6) found the heatmap shading every Category by size against the largest Category cell of its type. Rent lit every month and small Categories sat dark whatever they did, so the shading repeated what the Total column already says and never answered the page's question: which month was out of the ordinary?

- **Each Category's cells are shaded against its own Average** (GLOSSARY: Interval, averages use complete ones only), on a diverging scale of seven flat steps (`deviationLevel`, `DEVIATION_LEVELS` in `src/lib/reporting/heatmap.ts`): the neutral `rule` within a tenth either way, then three steps a side, past a tenth, three tenths and six tenths. Above means more booked the Average's way (more spent in a row of spending); below means less, and a refund in a row of spending is the furthest below.
- **Above in the ramp's teal, below in a new clay, `ramp-below`.** Neither side is a status colour, because a month above or below its usual is neither good nor bad. The clay stays at least ΔE 15 from the accent, every status colour and every ramp step, and from the teal under simulated colour-vision deficiencies (`design-tokens.test.ts`). Both sides share their mixes, so neither outshouts the other, and `ink` passes AA on every step.
- **Words as well as colour.** Each shaded cell's tooltip and accessible name say its step after its figure ("a little above usual").
- **Partial columns are not compared.** A partial Interval holds only part of its money, so its cells are unshaded and outlined, as are a row's with no Average.

## Considered Options

- **Keep shading by size.** Rejected: the Total and Average columns already rank the Categories, and the shading never showed change.
- **Deviation from the previous Interval.** Rejected: a single odd month would light up twice, once going up and again coming back.
- **A violet below.** Rejected: under simulated deuteranopia it came within ΔE 5 of the teal, so above and below merged.
- **`warning` or `negative` below.** Rejected: both are states, and `warning` is already Unclassified's scale.

## Consequences

- With no complete Interval in the Period there is no Average, so the Categories fall back to shading by size within their type, and the key says which reading is shown.
- Unclassified keeps its own warning scale by size (docs/design-system.md), and subtotals stay plain.
- A lumpy Category, such as Travel booked in two months a year, reads "far above usual" in the months it is booked. That is the honest reading of its Average.
