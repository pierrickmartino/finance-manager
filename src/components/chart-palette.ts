/**
 * Chart colours for categorical series: several Categories or Accounts on one bars, line, area or
 * Donut Card, their legends, and a Transaction's Split lines (`lineColor`). Not the ramp: that
 * teal-slate scale draws Analytics' Cards, and these hues are a separate order.
 *
 * Eight calm hues in OKLCH, chroma 0.05–0.12 like the rest of the palette (ADR-0028): none leads by
 * being loudest. They go round the wheel and alternate light and deep (jade, sand, periwinkle,
 * sage, rose, stone, terracotta, plum) so neighbouring series never collide: each adjacent pair,
 * the last against the first included, clears ΔE 8 (CIEDE2000) under simulated protan, deutan and
 * tritan vision, and every hue reaches 3:1 against `surface` (`src/lib/color/design-tokens.test.ts`
 * proves both). Assign slots in order; a ninth series folds into "Other" (`MAX_SERIES` in
 * chart-data). Text never takes a series colour, and no series is the accent or a ramp step, or sits near
 * one (ΔE ≥ 15). Text, grid and surface read the design system's `muted`, `rule` and `surface`
 * tokens (CSS variables from globals.css, their one home), so they are never copied here; the app
 * is dark only (ADR-0017), so there is one palette.
 */
export const CHART_PALETTE = {
  series: [
    'oklch(0.68 0.1 172)',
    'oklch(0.82 0.1 85)',
    'oklch(0.66 0.12 285)',
    'oklch(0.77 0.09 125)',
    'oklch(0.68 0.11 355)',
    'oklch(0.87 0.04 60)',
    'oklch(0.66 0.11 45)',
    'oklch(0.6 0.1 320)',
  ],
  text: 'var(--color-muted)',
  grid: 'var(--color-rule)',
  surface: 'var(--color-surface)',
} as const;

export type ChartPalette = typeof CHART_PALETTE;
