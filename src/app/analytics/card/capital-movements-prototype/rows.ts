import type { CapitalChanges, CapitalDirection, CapitalMovementsCard } from '@/lib/analytics/cards';
import { flowTone } from '../flow-tones';
import { ownName } from '../part-words';

/** PROTOTYPE, throwaway. One Category in one direction, over both stretches. */
export interface MovementRow {
  id: string;
  name: string;
  fullName: string;
  direction: CapitalDirection;
  color: string;
  now: number;
  then: number;
  /** now − then, positive when more moved that way. */
  change: number;
  percent: number | null;
  /** Null for what has nothing now: the Card has no link for it. */
  href: string | null;
}

export const DIRECTION_NAMES: Record<CapitalDirection, string> = {
  out: 'Money out',
  in: 'Money in',
};

/** What moved now, then what moved only over the Comparison period, each by itself. */
export function rowsOf(
  card: CapitalMovementsCard,
  changes: CapitalChanges,
  direction: CapitalDirection,
): MovementRow[] {
  const { parts, gone } = changes[direction];
  const current = card.series.flatMap((item): MovementRow[] => {
    const flow = item[direction];
    if (!flow) return [];
    const change = parts[item.key];
    return [
      {
        id: `${direction}-${item.key}`,
        name: ownName(item.label),
        fullName: item.label,
        direction,
        color: flowTone(direction, item.slot),
        now: flow.total,
        then: flow.total - (change?.amount ?? 0),
        change: change?.amount ?? 0,
        percent: change?.percent ?? null,
        href: flow.href,
      },
    ];
  });
  const past = gone.parts.map(({ key, label, change }): MovementRow => ({
    id: `${direction}-gone-${key}`,
    name: ownName(label),
    fullName: label,
    direction,
    color: 'var(--color-rule-strong)',
    now: 0,
    then: -change.amount,
    change: change.amount,
    percent: change.percent,
    href: null,
  }));
  return [...current, ...past];
}
