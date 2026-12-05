import type { PeriodPreset } from '@/lib/analytics/period';
import type { ServiceContext } from '../context';
import { swissToday } from '../fx/dates';
import { locateInLedger, type LedgerPlace } from '../transactions';
import { ledgerDataStart, ledgerPeriod, ledgerPreset, ledgerPresets } from './ledger-period';
import { getAccount } from '.';

/** An Account's Ledger as a list: its Account and Period preset (none: the one it opens on). */
export interface AccountLedgerList {
  accountId: string;
  preset: PeriodPreset | undefined;
  /** Swiss today when left out. */
  today?: string;
}

/**
 * Locates a Transaction in an Account's Ledger over the Period its preset gives, resolved as the
 * Ledger itself resolves it (`readLedger`), so the drawer steps through the rows on screen.
 */
export async function locateInAccountLedger(
  ctx: ServiceContext,
  list: AccountLedgerList,
  id: string,
): Promise<LedgerPlace> {
  const account = await getAccount(ctx, list.accountId);
  const today = list.today ?? swissToday();
  const dataStart = await ledgerDataStart(ctx.db, account.id);
  const preset = ledgerPreset(account, ledgerPresets(today, dataStart), list.preset);
  const period = ledgerPeriod(preset, today, dataStart);
  return locateInLedger(ctx, { accountId: account.id, ...period }, id);
}
