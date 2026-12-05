import { isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import { searchValues, transactionsHref, withQuery } from '@/lib/transactions/links';
import type { AccountKind } from '@/server/services/accounts/input';
import type { DateSpan } from '@/server/services/reporting/periods';
import type { LedgerPlace } from '@/server/services/transactions/locate';

/**
 * An Accounts page link: the selected Account (or the New Account form), the date and the
 * account kind the list is narrowed to.
 */
export function accountsHref(params: {
  account?: string;
  date?: string;
  kind?: AccountKind;
}): string {
  const search = new URLSearchParams();
  if (params.account) search.set('account', params.account);
  if (params.date) search.set('date', params.date);
  if (params.kind) search.set('kind', params.kind);
  const query = search.toString();
  return query ? `/accounts?${query}` : '/accounts';
}

/** The tabs of an Account's page: its Ledger (the default) and Manage (Imports, settings…). */
export type AccountTab = 'ledger' | 'manage';

/** The tab `?tab=` names: the Ledger for none, or for one it doesn't know. */
export function accountTabOf(param: string | string[] | undefined): AccountTab {
  return param === 'manage' ? 'manage' : 'ledger';
}

/**
 * An Account page link, on the given tab (bare for the Ledger, the default). The Ledger keeps its
 * own Period preset in `period`, apart from Analytics' (none: the one it opens on), and the
 * Transaction open in the Transaction drawer over it in `selected` (ADR-0024).
 */
export function accountHref(
  accountId: string,
  params: { tab?: AccountTab; period?: PeriodPreset; selected?: string } = {},
): string {
  const path = `/accounts/${encodeURIComponent(accountId)}`;
  if (params.tab === 'manage') return `${path}?tab=manage`;
  const query = new URLSearchParams();
  if (params.period) query.set('period', params.period);
  if (params.selected) query.set('selected', params.selected);
  return withQuery(path, query);
}

/**
 * The Ledger as the list a Transaction detail steps through (ADR-0013): the Account and its
 * Period preset (none: the one the Ledger opens on).
 */
export interface LedgerList {
  accountId: string;
  period: PeriodPreset | undefined;
}

/** The URL parameter naming the Account whose Ledger a Transaction detail was opened from. */
export const LEDGER_LIST_PARAM = 'ledger';

/** The Transaction detail of `id` stepping through a Ledger. */
export function ledgerDetailHref(id: string, list: LedgerList): string {
  const query = new URLSearchParams({ [LEDGER_LIST_PARAM]: list.accountId });
  if (list.period) query.set('period', list.period);
  return withQuery(`/transactions/${encodeURIComponent(id)}`, query);
}

/**
 * Where deleting a Transaction opened from a Ledger returns to: the Ledger, with the deleted
 * Transaction's next neighbour open in the Transaction drawer, else its previous one. `place` is
 * where it sat before the delete (null: unknown).
 */
export function ledgerAfterDeleteHref(
  list: LedgerList,
  place: Pick<LedgerPlace, 'previousId' | 'nextId'> | null,
): string {
  const selected = place?.nextId ?? place?.previousId ?? undefined;
  return accountHref(list.accountId, { period: list.period, selected });
}

/** The Ledger a Transaction detail was opened from, read from its URL; null for none. */
export function readLedgerList(
  params: Record<string, string | string[] | undefined>,
): LedgerList | null {
  const accountId = params[LEDGER_LIST_PARAM];
  if (typeof accountId !== 'string' || !accountId.trim()) return null;
  return { accountId: accountId.trim(), period: ledgerPresetOf(params.period) };
}

/** The Ledger's Period preset `?period=` names; none for a missing, unknown or repeated one. */
export function ledgerPresetOf(param: string | string[] | undefined): PeriodPreset | undefined {
  return isPeriodPreset(param) ? param : undefined;
}

/** The Transactions list filtered to the Account and a Ledger Period's dates. */
export function ledgerTransactionsHref(accountId: string, { from, to }: DateSpan): string {
  return transactionsHref(searchValues({ accountId, from, to }));
}
