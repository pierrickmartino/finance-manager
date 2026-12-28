import { turnArcs } from '@/lib/reporting/ring';
import type { RingChanges } from './cards';

/**
 * A breakdown's ring over the Comparison period (GLOSSARY), worked back from the ring now and its
 * changes: the same parts in the same order, so each is found again in the inner ring, then what
 * had money then and has none now, as one part. Amounts are as the Card shows them (spending
 * positive), in CHF minor units.
 */

/** One part of the earlier ring. */
export interface EarlierPart {
  /** 0 when it had nothing then. */
  value: number;
  /** Of the earlier whole, by magnitude (0–1). */
  share: number;
  /** Its sign goes against the earlier total's. */
  isCounter: boolean;
  /** Radians, clockwise from the top. */
  start: number;
  end: number;
}

export interface EarlierRing {
  total: number;
  /** One per part of the ring now, in its order. */
  parts: EarlierPart[];
  /** What has nothing now, together, last; null when there is none. */
  gone: EarlierPart | null;
}

interface ShownPart {
  label: string;
  /** As the Card shows it. */
  value: number;
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

export function earlierRing(now: ShownPart[], changes: RingChanges): EarlierRing {
  const hasGone = changes.gone.parts.length > 0;
  const values = [
    ...now.map(({ label, value }) => value - (changes.parts[label]?.amount ?? 0)),
    ...(hasGone ? [0 - changes.gone.change.amount] : []),
  ];
  const total = sum(values);
  const whole = sum(values.map(Math.abs));
  const shares = values.map((value) => (whole === 0 ? 0 : Math.abs(value) / whole));
  const arcs = turnArcs(shares);
  const parts = values.map((value, i) => ({
    value,
    share: shares[i]!,
    isCounter: value * total < 0,
    ...arcs[i]!,
  }));
  return {
    total,
    parts: parts.slice(0, now.length),
    gone: hasGone ? parts.at(-1)! : null,
  };
}
