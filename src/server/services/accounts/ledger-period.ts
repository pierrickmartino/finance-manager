import {
  PERIOD_PRESETS,
  periodStart,
  presetPeriod,
  type PeriodPreset,
} from '@/lib/analytics/period';
import type { Queryable } from '@/server/db/client';
import type { DateSpan } from '../reporting/periods';
import type { Account } from '.';

/**
 * The Ledger's own Period (GLOSSARY: Period, Period preset; ADR-0021): chosen by preset and ending
 * today, but for a Ledger the "first Transaction" is the Account's own first Transaction or
 * Balance snapshot. All time starts there, and presets that would start before it are not offered.
 */

/** The preset a Ledger opens on: Last 30 days, or All time for an archived Account. */
const OPENING_PRESET: PeriodPreset = 'rolling-30-days';
const ARCHIVED_OPENING_PRESET: PeriodPreset = 'all-time';

/** The Account's first Transaction's or Balance snapshot's date, the earlier one; null for none. */
export async function ledgerDataStart(db: Queryable, accountId: string): Promise<string | null> {
  const result = await db.query<{ start: string | null }>(
    `SELECT least(
       (SELECT min(booking_date) FROM "transaction" WHERE account_id = $1),
       (SELECT min(date) FROM balance_snapshot WHERE account_id = $1)) AS start`,
    [accountId],
  );
  return result.rows[0]?.start ?? null;
}

/**
 * The presets offered on `today` for data starting on `dataStart`, in the control's order: those
 * starting on or after it, and All time always. With no data, All time alone.
 */
export function ledgerPresets(today: string, dataStart: string | null): PeriodPreset[] {
  return PERIOD_PRESETS.filter(
    (preset) =>
      preset === 'all-time' ||
      (dataStart !== null && periodStart(presetPeriod(preset), today) >= dataStart),
  );
}

/**
 * The preset a Ledger is read over: the one asked for, else the one it opens on (All time for an
 * archived Account), or All time when that one is not offered. A preset asked for is read as it
 * is, offered or not.
 */
export function ledgerPreset(
  account: Pick<Account, 'archivedAt'>,
  offered: readonly PeriodPreset[],
  asked: PeriodPreset | undefined,
): PeriodPreset {
  if (asked) return asked;
  const opening = account.archivedAt ? ARCHIVED_OPENING_PRESET : OPENING_PRESET;
  return offered.includes(opening) ? opening : 'all-time';
}

/** The Period a preset gives on `today`: All time from the data's start, never past today. */
export function ledgerPeriod(
  preset: PeriodPreset,
  today: string,
  dataStart: string | null,
): DateSpan {
  const from = periodStart(presetPeriod(preset), today, dataStart);
  return { from: from > today ? today : from, to: today };
}
