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
async function ledgerDataStart(db: Queryable, accountId: string): Promise<string | null> {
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
function ledgerPresets(today: string, dataStart: string | null): PeriodPreset[] {
  return PERIOD_PRESETS.filter(
    (preset) =>
      preset === 'all-time' ||
      (dataStart !== null && periodStart(presetPeriod(preset), today) >= dataStart),
  );
}

/**
 * The preset a Ledger is read over: the one asked for when it is offered, else the one it opens
 * on (All time for an archived Account), or All time when that one is not offered either. A
 * preset that is not offered would start before the Account's data, so it is read as an unknown
 * one is.
 */
function ledgerPreset(
  account: Pick<Account, 'archivedAt'>,
  offered: readonly PeriodPreset[],
  asked: PeriodPreset | undefined,
): PeriodPreset {
  if (asked && offered.includes(asked)) return asked;
  const opening = account.archivedAt ? ARCHIVED_OPENING_PRESET : OPENING_PRESET;
  return offered.includes(opening) ? opening : 'all-time';
}

/** A Ledger's Period as resolved: the presets offered, the one read over and its days. */
export interface LedgerPeriodChoice {
  presets: PeriodPreset[];
  preset: PeriodPreset;
  period: DateSpan;
}

/**
 * Resolves the Period an Account's Ledger is read over on `today` for the preset asked for (none:
 * the one it opens on). The Ledger and the drawer's locate both resolve it here, so the drawer
 * steps through the rows on screen.
 */
export async function resolveLedgerPeriod(
  db: Queryable,
  account: Pick<Account, 'id' | 'archivedAt'>,
  asked: PeriodPreset | undefined,
  today: string,
): Promise<LedgerPeriodChoice> {
  const dataStart = await ledgerDataStart(db, account.id);
  const presets = ledgerPresets(today, dataStart);
  const preset = ledgerPreset(account, presets, asked);
  return { presets, preset, period: ledgerPeriod(preset, today, dataStart) };
}

/** The Period a preset gives on `today`: All time from the data's start, never past today. */
function ledgerPeriod(preset: PeriodPreset, today: string, dataStart: string | null): DateSpan {
  const from = periodStart(presetPeriod(preset), today, dataStart);
  return { from: from > today ? today : from, to: today };
}
