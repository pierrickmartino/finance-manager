import type { AccountKind } from '@/server/services/accounts/input';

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

/** An Account page link, on the given tab (bare for the Ledger, the default). */
export function accountHref(accountId: string, params: { tab?: AccountTab } = {}): string {
  const path = `/accounts/${encodeURIComponent(accountId)}`;
  return params.tab === 'manage' ? `${path}?tab=manage` : path;
}
