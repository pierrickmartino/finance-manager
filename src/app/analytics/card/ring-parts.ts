import type { AmountChange, GoneChange, RingChanges } from '@/lib/analytics/cards';
import type { EarlierPart, EarlierRing } from '@/lib/analytics/ring-comparison';
import type { RingSlice } from '@/lib/reporting/ring';
import { ringTone } from './flow-tones';
import { ownName } from './part-words';

/** A part's stretch of one ring, with its amount as the Card shows it. */
export type RingStretch = Pick<RingSlice, 'value' | 'share' | 'isCounter' | 'start' | 'end'>;

/** A part of a breakdown over both stretches: one slice of each ring, and one row of the list. */
export interface RingPart {
  key: string;
  /** Its own name ("Car"). */
  name: string;
  /** Its name in full ("Transport › Car"); of what has nothing now, every name. */
  fullName: string;
  href: string | null;
  /** A CSS colour. */
  fill: string;
  isUnclassified: boolean;
  /** Null when it has nothing now. */
  now: RingStretch | null;
  /** Null when not compared, or when it had nothing then. */
  then: EarlierPart | null;
  /** Null when not compared. */
  change: AmountChange | null;
  /** On what has nothing now alone: each of its Categories. */
  gone?: GoneChange[];
}

/** Of a neutral quieter than "Other"'s: it is on the earlier ring alone. */
const GONE_FILL = 'var(--color-rule)';

function gonePart(gone: RingChanges['gone'], then: EarlierPart): RingPart {
  const [first, ...others] = gone.parts;
  return {
    key: 'gone',
    name: others.length === 0 ? ownName(first!.label) : `None now (${gone.parts.length})`,
    fullName: gone.parts.map(({ label }) => label).join(', '),
    href: null,
    fill: GONE_FILL,
    isUnclassified: false,
    now: null,
    then,
    change: gone.change,
    gone: gone.parts,
  };
}

/** Every part the ring draws, in its order, then what has nothing now, together. */
export function ringParts(
  slices: RingSlice[],
  changes: RingChanges | null,
  earlier: EarlierRing | null,
): RingPart[] {
  const parts = slices.map((slice, i): RingPart => {
    const then = earlier?.parts[i];
    return {
      key: `part ${slice.label}`,
      name: ownName(slice.label),
      fullName: slice.label,
      href: slice.href,
      fill: slice.isUnclassified
        ? 'var(--color-warning-tint)'
        : ringTone(slice.isOther ? null : slice.tone),
      isUnclassified: slice.isUnclassified,
      now: slice,
      then: then && then.value !== 0 ? then : null,
      change: changes?.parts[slice.label] ?? null,
    };
  });
  return changes && earlier?.gone ? [...parts, gonePart(changes.gone, earlier.gone)] : parts;
}
