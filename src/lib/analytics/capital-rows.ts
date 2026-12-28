import type {
  AmountChange,
  CapitalDirection,
  CapitalDirectionChanges,
  CapitalFlow,
  CapitalSeries,
} from './cards';

/** An amount over the Comparison period, and what has changed since. */
export interface EarlierAmount {
  /** CHF minor units; 0 where nothing was booked then. */
  value: number;
  change: AmountChange;
}

/** A Category in one direction of the Capital movements, over the Period and the Comparison period. */
export interface CapitalRow {
  key: string;
  label: string;
  /** Its place among the tones; null for "Other" and for what has nothing now. */
  slot: number | null;
  /** Null when nothing moved this way over the Period. */
  now: CapitalFlow | null;
  /** Null when not compared. */
  earlier: EarlierAmount | null;
}

/** The same amount over the Comparison period, from what it is now and its change since. */
export const earlierAmount = (now: number, change: AmountChange): EarlierAmount => ({
  value: now - change.amount,
  change,
});

/**
 * One direction's rows: each Category that moved in it over the Period, then each that only did
 * over the Comparison period, so the rows' changes add up to the direction's.
 */
export function capitalRows(
  series: readonly CapitalSeries[],
  direction: CapitalDirection,
  changes: CapitalDirectionChanges | undefined,
): CapitalRow[] {
  const current = series.flatMap(({ key, label, slot, ...flows }): CapitalRow[] => {
    const now = flows[direction];
    if (!now) return [];
    const change = changes?.parts[key];
    return [{ key, label, slot, now, earlier: change ? earlierAmount(now.total, change) : null }];
  });
  const gone = (changes?.gone.parts ?? []).map(({ key, label, change }): CapitalRow => ({
    key,
    label,
    slot: null,
    now: null,
    earlier: earlierAmount(0, change),
  }));
  return [...current, ...gone];
}
