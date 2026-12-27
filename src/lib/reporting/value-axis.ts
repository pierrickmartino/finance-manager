/**
 * A chart's value axis (docs/design-system/charts.md, "Charts"): a few round ticks spanning every value
 * and zero, a step of 1, 2 or 5 times a power of ten, never under one franc. Amounts in minor
 * units.
 */

export interface ValueAxis {
  /** The axis' bottom and top: the plot's scale runs between them. */
  min: number;
  max: number;
  /** From `min` to `max`, a step apart; zero is always one of them. */
  ticks: number[];
}

/** About how many steps the axis is cut into. */
const TARGET_STEPS = 4;

/** The smallest step: the labels are whole francs. */
const MIN_STEP = 100;

const NICE_FACTORS = [1, 2, 5, 10] as const;

/** The round step closest above `raw`: 1, 2 or 5 times a power of ten. */
function niceStep(raw: number): number {
  if (raw <= MIN_STEP) return MIN_STEP;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const factor = NICE_FACTORS.find((f) => f * magnitude >= raw) ?? 10;
  return factor * magnitude;
}

export function valueAxisOf(values: readonly number[]): ValueAxis {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const step = niceStep((high - low) / TARGET_STEPS);
  const min = Math.floor(low / step) * step;
  const top = Math.ceil(high / step) * step;
  const max = top > min ? top : min + step;
  const count = Math.round((max - min) / step);
  const ticks = Array.from({ length: count + 1 }, (_, i) => min + i * step);
  return { min, max, ticks };
}

/** A tick's short label: whole francs, in thousands from 1000 ("500", "1.5k", "100k"). */
export function axisTickLabel(tick: number): string {
  const francs = Math.round(tick / 100);
  return Math.abs(francs) >= 1000 ? `${Math.round(francs / 100) / 10}k` : String(francs);
}
