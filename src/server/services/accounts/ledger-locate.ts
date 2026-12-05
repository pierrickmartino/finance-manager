import type { PeriodPreset } from '@/lib/analytics/period';
import type { ServiceContext } from '../context';
import { swissToday } from '../fx/dates';
import { locateInLedger, type LedgerPlace } from '../transactions';
import { resolveLedgerPeriod } from './ledger-period';
import { getAccount } from '.';

/**
 * An Account's Ledger as a list a Transaction detail steps through (ADR-0013): its Account and
 * the Period preset asked for (none: the one it opens on).
 */
export interface LedgerList {
  accountId: string;
  preset: PeriodPreset | undefined;
}

/**
 * Locates a Transaction in an Account's Ledger over the Period its preset gives on `today`
 * (default: Swiss today), resolved as the Ledger itself resolves it (`resolveLedgerPeriod`), so
 * the drawer steps through the rows on screen.
 */
export async function locateInAccountLedger(
  ctx: ServiceContext,
  list: LedgerList,
  id: string,
  today: string = swissToday(),
): Promise<LedgerPlace> {
  const account = await getAccount(ctx, list.accountId);
  const { period } = await resolveLedgerPeriod(ctx.db, account, list.preset, today);
  return locateInLedger(ctx, { accountId: account.id, ...period }, id);
}
