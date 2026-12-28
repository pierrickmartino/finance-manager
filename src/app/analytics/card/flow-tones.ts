import type { CapitalDirection } from '@/lib/analytics/cards';

/**
 * The flat tones of the parts of a flow (docs/design-system/charts.md, "Capital movements" and
 * "Rings"), the largest part first, `RING_TONES` long: money in takes the ramp, as every ring
 * does, and the Capital movements' money out the red of Profit per interval's losses. Variables are written out, as Tailwind only emits a theme
 * variable a source file names.
 */

const IN_TONES = [
  'var(--color-ramp-1)',
  'var(--color-ramp-2)',
  'var(--color-ramp-3)',
  'var(--color-ramp-4)',
  'var(--color-ramp-5)',
] as const;

/**
 * How much `negative` each money out tone mixes into `surface`, in %. The heatmap's loss scale
 * (`LOSS_LEVELS`) mixes the same two tokens, but jumps from 82 to 38 and goes too faint for a
 * mark without a number, so these steps are even and stop at 43.
 */
export const OUT_MIXES = [100, 84, 69, 55, 43] as const;

const OUT_TONES = OUT_MIXES.map(
  (mix) => `color-mix(in srgb, var(--color-negative) ${mix}%, var(--color-surface))`,
);

const TONES: Record<CapitalDirection, readonly string[]> = { in: IN_TONES, out: OUT_TONES };

/** "Other"'s tone, in either direction. */
const OTHER_TONE = 'var(--color-rule-strong)';

/** The tone of the part at `slot` of a ring, whichever way its money moved; null for "Other". */
export const ringTone = (slot: number | null): string => flowTone('in', slot);

/** The tone of the part at `slot` of a flow, null for "Other". */
export function flowTone(direction: CapitalDirection, slot: number | null): string {
  return (slot === null ? undefined : TONES[direction][slot]) ?? OTHER_TONE;
}
