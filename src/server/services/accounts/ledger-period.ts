import {
  DEFAULT_PERIOD,
  PERIOD_PRESETS,
  QUICK_PERIOD_PRESETS,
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

/** The preset a Ledger opens on when it can, as Analytics does. */
const OPENING_PRESET: PeriodPreset = DEFAULT_PERIOD.preset;

/** An archived Account's Ledger opens on All time. */
const ARCHIVED_OPENING_PRESET: PeriodPreset = 'all-time';

/** The days the Account's Transactions and Balance snapshots span; nulls for none. */
interface LedgerDataSpan {
  /** The first Transaction's or Balance snapshot's date, the earlier one. */
  start: string | null;
  /** The last Transaction's or Balance snapshot's date, the later one. */
  end: string | null;
}

async function ledgerDataSpan(db: Queryable, accountId: string): Promise<LedgerDataSpan> {
  const result = await db.query<LedgerDataSpan>(
    `SELECT least(
       (SELECT min(booking_date) FROM "transaction" WHERE account_id = $1),
       (SELECT min(date) FROM balance_snapshot WHERE account_id = $1)) AS start,
     greatest(
       (SELECT max(booking_date) FROM "transaction" WHERE account_id = $1),
       (SELECT max(date) FROM balance_snapshot WHERE account_id = $1)) AS "end"`,
    [accountId],
  );
  return result.rows[0] ?? { start: null, end: null };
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
 * The preset a Ledger opens on: Last 12 months, or when it is not offered or misses the latest
 * Transaction or Balance snapshot, the shortest offered quick preset (the control's segments, in
 * their order) whose Period holds it, so it never opens on an empty table while there is data; All
 * time when none does, or for an archived Account.
 */
function openingPreset(
  account: Pick<Account, 'archivedAt'>,
  offered: readonly PeriodPreset[],
  today: string,
  dataEnd: string | null,
): PeriodPreset {
  if (account.archivedAt || dataEnd === null) return ARCHIVED_OPENING_PRESET;
  const holdsLatest = [OPENING_PRESET, ...QUICK_PERIOD_PRESETS].find(
    (preset) => offered.includes(preset) && periodStart(presetPeriod(preset), today) <= dataEnd,
  );
  return holdsLatest ?? 'all-time';
}

/**
 * The preset a Ledger is read over: the one asked for when it is offered, else the one it opens
 * on (`openingPreset`). A preset that is not offered would start before the Account's data, so it
 * is read as an unknown one is.
 */
function ledgerPreset(
  account: Pick<Account, 'archivedAt'>,
  offered: readonly PeriodPreset[],
  asked: PeriodPreset | undefined,
  today: string,
  dataEnd: string | null,
): PeriodPreset {
  if (asked && offered.includes(asked)) return asked;
  return openingPreset(account, offered, today, dataEnd);
}

/** A Ledger's Period as resolved: the presets offered, the one read over and its days. */
export interface LedgerPeriodChoice {
  presets: PeriodPreset[];
  preset: PeriodPreset;
  period: DateSpan;
  /** The Account's latest Transaction's or Balance snapshot's date; null for none. */
  latestDate: string | null;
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
  const { start, end } = await ledgerDataSpan(db, account.id);
  const presets = ledgerPresets(today, start);
  const preset = ledgerPreset(account, presets, asked, today, end);
  return { presets, preset, period: ledgerPeriod(preset, today, start), latestDate: end };
}

/** The Period a preset gives on `today`: All time from the data's start, never past today. */
function ledgerPeriod(preset: PeriodPreset, today: string, dataStart: string | null): DateSpan {
  const from = periodStart(presetPeriod(preset), today, dataStart);
  return { from: from > today ? today : from, to: today };
}
