/**
 * The ramp's gradients (docs/design-system.md, "Charts"; ADR-0028): the teal slate, light → deep, in
 * fills only. They fill the sparklines, the trend cards' bars and a line flow's two areas.
 * Never text, a line, a stroke or an outline; never the heatmap (a stepped single hue). They
 * are atmosphere and never mark a state: hatching, dashes and outlines still say "partial", and
 * the accent still marks the point. No text sits on them.
 *
 * SVG marks draw them with `RampGradient` (src/components/ramp-gradient.tsx), HTML ones take
 * `cssGradient`.
 */

export type RampStep = 'ramp-1' | 'ramp-2' | 'ramp-3' | 'ramp-4' | 'ramp-5';

export interface RampStop {
  token: RampStep;
  /** 0–1: how much of the step shows over what is behind. */
  alpha: number;
  /** 0–1 along the gradient. */
  at: number;
}

export interface RampFill {
  /** Which way the gradient runs, across the mark's own box. */
  direction: 'down' | 'up' | 'down-right';
  stops: readonly RampStop[];
}

const stop = (token: RampStep, alpha: number, at: number): RampStop => ({ token, alpha, at });

export const RAMP_FILLS = {
  /** Under a sparkline's line: the light step at the line, fading through to the deep one at its foot. */
  sparkline: {
    direction: 'down',
    stops: [stop('ramp-1', 0.45, 0), stop('ramp-3', 0.25, 0.55), stop('ramp-5', 0.08, 1)],
  },
  /**
   * A line flow's two overlapping areas, each fading from its own line to nothing at its foot:
   * income in the light step, expense in a deep one, three steps apart so where they overlap both
   * still read. The lines over them are flat steps (`ramp-1`, `ramp-4`), never a gradient.
   */
  incomeArea: { direction: 'down', stops: [stop('ramp-1', 0.4, 0), stop('ramp-1', 0, 1)] },
  expenseArea: { direction: 'down', stops: [stop('ramp-4', 0.4, 0), stop('ramp-4', 0, 1)] },
  /** A trend card's bars (all but the hatched one): the deep step at the foot, the light one at the top. */
  trendBar: {
    direction: 'up',
    stops: [stop('ramp-5', 0.5, 0), stop('ramp-3', 0.6, 0.5), stop('ramp-1', 0.7, 1)],
  },
} as const satisfies Record<string, RampFill>;

/** Where a gradient runs, across its mark's box: as a CSS direction and as an SVG vector. */
export interface RampDirection {
  css: string;
  vector: { x1: number; y1: number; x2: number; y2: number };
}

/** The one map of directions, so the HTML and SVG gradients always run the same way. */
export const RAMP_DIRECTIONS: Record<RampFill['direction'], RampDirection> = {
  down: { css: 'to bottom', vector: { x1: 0, y1: 0, x2: 0, y2: 1 } },
  up: { css: 'to top', vector: { x1: 0, y1: 1, x2: 0, y2: 0 } },
  'down-right': { css: 'to bottom right', vector: { x1: 0, y1: 0, x2: 1, y2: 1 } },
};

/** The fill as a CSS `background-image`, its steps read from the tokens. */
export function cssGradient(fill: RampFill): string {
  const stops = fill.stops.map(
    ({ token, alpha, at }) =>
      `color-mix(in srgb, var(--color-${token}) ${alpha * 100}%, transparent) ${at * 100}%`,
  );
  return `linear-gradient(${RAMP_DIRECTIONS[fill.direction].css}, ${stops.join(', ')})`;
}
