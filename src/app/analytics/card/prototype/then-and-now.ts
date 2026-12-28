/* PROTOTYPE, throwaway. */
import type { RingChanges } from '@/lib/analytics/cards';
import type { RingSlice } from '@/lib/reporting/ring';
import { flowTone } from '../flow-tones';
import { ownName } from '../ring';

/** A Category over both stretches, spending positive, in CHF minor units. */
export interface ThenAndNow {
  key: string;
  name: string;
  fullName: string;
  href: string | null;
  /** A CSS colour. */
  fill: string;
  isUnclassified: boolean;
  now: number;
  then: number;
  delta: number;
  percent: number | null;
  isGood: boolean | null;
}

/** Every part shown now, in the ring's order, then each that has nothing now. */
export function thenAndNow(slices: RingSlice[], changes: RingChanges): ThenAndNow[] {
  const shown = slices.map((slice): ThenAndNow => {
    const change = changes.parts[slice.label];
    const now = 0 - slice.value;
    const delta = change?.amount ?? 0;
    return {
      key: slice.label,
      name: ownName(slice.label),
      fullName: slice.label,
      href: slice.href,
      fill: slice.isUnclassified
        ? 'var(--color-warning)'
        : flowTone('out', slice.isOther ? null : slice.tone),
      isUnclassified: slice.isUnclassified,
      now,
      then: now - delta,
      delta,
      percent: change?.percent ?? null,
      isGood: change?.isGood ?? null,
    };
  });
  const gone = changes.gone.parts.map(({ key, label, isUnclassified, change }): ThenAndNow => ({
    key: `gone ${key}`,
    name: ownName(label),
    fullName: label,
    href: null,
    fill: 'var(--color-rule)',
    isUnclassified,
    now: 0,
    then: 0 - change.amount,
    delta: change.amount,
    percent: null,
    isGood: change.isGood,
  }));
  return [...shown, ...gone];
}
