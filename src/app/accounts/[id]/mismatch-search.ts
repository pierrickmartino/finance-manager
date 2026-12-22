import type { SnapshotCheck } from '@/server/services/balance-snapshots';

type Check = Pick<SnapshotCheck, 'date' | 'isMismatch' | 'computedMinor'>;

/**
 * The date of the last Balance snapshot that agreed with the computed balance before the first one
 * that doesn't: what went wrong lies after it. Null when none did, or nothing disagrees.
 */
export function lastMatchBeforeMismatch(checks: readonly Check[]): string | null {
  const byDate = checks.toSorted((a, b) => a.date.localeCompare(b.date));
  const first = byDate.findIndex((check) => check.isMismatch);
  if (first === -1) return null;
  const matching = byDate.slice(0, first).filter((check) => check.computedMinor !== null);
  return matching.at(-1)?.date ?? null;
}
