import { isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import { searchValues, transactionsHref } from '@/lib/transactions/links';
import type { AccountKind } from '@/server/services/accounts/input';
import type { DateSpan } from '@/server/services/reporting/periods';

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
 * own Period preset in `period`, apart from Analytics' (none: the one it opens on).
 */
export function accountHref(
  accountId: string,
  params: { tab?: AccountTab; period?: PeriodPreset } = {},
): string {
  const path = `/accounts/${encodeURIComponent(accountId)}`;
  if (params.tab === 'manage') return `${path}?tab=manage`;
  return params.period ? `${path}?${new URLSearchParams({ period: params.period })}` : path;
}

/** The Ledger's Period preset `?period=` names; none for a missing, unknown or repeated one. */
export function ledgerPresetOf(param: string | string[] | undefined): PeriodPreset | undefined {
  return isPeriodPreset(param) ? param : undefined;
}

/** The Transactions list filtered to the Account and a Ledger Period's dates. */
export function ledgerTransactionsHref(accountId: string, { from, to }: DateSpan): string {
  return transactionsHref(searchValues({ accountId, from, to }));
}
