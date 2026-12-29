import { addHref, type AddKind } from '@/lib/add-param';
import { isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import { openingPageOf, originToParams, type DrillOrigin } from '@/lib/reporting/drill-origin';
import { searchValues, transactionsHref, withQuery } from '@/lib/transactions/links';
import type { AccountKind } from '@/lib/accounts/kinds';
import type { LedgerList as LocatedLedger } from '@/server/services/accounts/ledger-locate';
import type { DateSpan } from '@/server/services/reporting/periods';
import type { LedgerPlace } from '@/server/services/transactions/locate';

/** A Ledger as a Transaction detail's list, with the page whose figure opened its Account. */
export interface LedgerList extends LocatedLedger {
  origin?: DrillOrigin;
}

function addOrigin(query: URLSearchParams, origin: DrillOrigin | undefined): URLSearchParams {
  return origin ? new URLSearchParams([...query, ...originToParams(origin)]) : query;
}

/**
 * An Accounts page link: the date, the date it is compared with and the account kind the page is
 * narrowed to, and where it was opened from when it should link back there (Analytics).
 */
export function accountsHref(params: {
  date?: string;
  since?: string;
  kind?: AccountKind;
  origin?: DrillOrigin;
}): string {
  const search = new URLSearchParams();
  if (params.date) search.set('date', params.date);
  if (params.since) search.set('since', params.since);
  if (params.kind) search.set('kind', params.kind);
  return withQuery('/accounts', addOrigin(search, params.origin));
}

/**
 * The Accounts page with its Add drawer open, where an Account is added; its kind starting as
 * `kind` (a loan Account for a Tranche), the list narrowed to it.
 */
export function addAccountHref(kind?: AccountKind): string {
  return addHref('/accounts', kind ? new URLSearchParams({ kind }) : '', 'account');
}

/** A link to an Account's page, with or without a query. */
export type AccountPageHref = `/accounts/${string}`;

/** The tabs of an Account's page: its Ledger (the default) and Manage (Imports, Balance snapshots…). */
export type AccountTab = 'ledger' | 'manage';

/** The tab `?tab=` names: the Ledger for none, or for one it doesn't know. */
export function accountTabOf(param: string | string[] | undefined): AccountTab {
  return param === 'manage' ? 'manage' : 'ledger';
}

/** The Ledger tab's tiles (ADR-0050), as `?tile=` names the open one. */
export const ACCOUNT_TILES = [
  'balance',
  'money',
  'categories',
  'payees',
  'statement-balances',
  'ledger',
] as const;
export type AccountTile = (typeof ACCOUNT_TILES)[number];
export const TILE_PARAM = 'tile';

/**
 * The open tile: the one `?tile=` names, else the Ledger's when a Transaction is open over it
 * (`?selected=`), so links to a Transaction in its Ledger need not name the tile. Null for none.
 */
export function openTileOf(params: Pick<URLSearchParams, 'get'>): AccountTile | null {
  const named = ACCOUNT_TILES.find((tile) => tile === params.get(TILE_PARAM));
  return named ?? (params.get('selected') ? 'ledger' : null);
}

/**
 * An Account page link, on the given tab (bare for the Ledger, the default). The Ledger keeps its
 * own Period preset in `period`, apart from Analytics' (none: the one it opens on), and the
 * Transaction open in the Transaction drawer over it in `selected` (ADR-0024). The Manage tab
 * carries the Period too, unread there, so going back to the Ledger keeps it.
 */
export function accountHref(
  accountId: string,
  params: {
    tab?: AccountTab;
    period?: PeriodPreset;
    selected?: string;
    /** The Ledger tab's open tile; the Ledger's goes unsaid with a Transaction selected. */
    tile?: AccountTile;
    /** Every Manual transaction on the Manage tab, not only the latest ones. */
    showsAllManual?: boolean;
    /** The page whose figure opened the Account's, for its way back. */
    origin?: DrillOrigin;
  } = {},
): AccountPageHref {
  const path: AccountPageHref = `/accounts/${encodeURIComponent(accountId)}`;
  const query = new URLSearchParams();
  if (params.tab === 'manage') query.set('tab', 'manage');
  if (params.period) query.set('period', params.period);
  if (params.tile && params.tab !== 'manage' && !(params.selected && params.tile === 'ledger')) {
    query.set(TILE_PARAM, params.tile);
  }
  if (params.selected && params.tab !== 'manage') query.set('selected', params.selected);
  if (params.showsAllManual && params.tab === 'manage') query.set('manual', 'all');
  return withQuery(path, addOrigin(query, params.origin));
}

/** An Account's page with an Add drawer open on it, on the given tab and Ledger Period. */
export function accountAddHref(
  accountId: string,
  kind: AddKind,
  params: { tab?: AccountTab; period?: PeriodPreset } = {},
): string {
  const [path = '', query = ''] = accountHref(accountId, params).split('?');
  return addHref(path, query, kind);
}

/** The id of a Balance snapshot's row in the Ledger, which a mismatch links to. */
export function snapshotRowId(date: string): string {
  return `snapshot-${date}`;
}

/**
 * The Account's Ledger where a Statement balance stands among the Transactions around it, at its
 * own row for a Balance snapshot. Over All time: a shorter Period may start before the Account's
 * data, which its Ledger then doesn't offer.
 */
export function statementLedgerHref(
  accountId: string,
  date: string,
  source: 'import' | 'snapshot',
): string {
  const ledger = accountHref(accountId, { period: 'all-time', tile: 'ledger' });
  return source === 'snapshot' ? `${ledger}#${snapshotRowId(date)}` : ledger;
}

/** A section of the Manage tab: its Import form, its Imports, or its Balance snapshots. */
export function manageSectionHref(
  accountId: string,
  section: 'import-file' | 'imports' | 'balance-snapshots',
): string {
  return `${accountHref(accountId, { tab: 'manage' })}#${section}`;
}

/** The URL parameter naming the Account whose Ledger a Transaction detail was opened from. */
export const LEDGER_LIST_PARAM = 'ledger';

/** The Transaction detail of `id` stepping through a Ledger. */
export function ledgerDetailHref(id: string, list: LedgerList): string {
  const query = new URLSearchParams({ [LEDGER_LIST_PARAM]: list.accountId });
  if (list.preset) query.set('period', list.preset);
  return withQuery(`/transactions/${encodeURIComponent(id)}`, addOrigin(query, list.origin));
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
  return accountHref(list.accountId, {
    period: list.preset,
    selected,
    tile: 'ledger',
    origin: list.origin,
  });
}

/** The Ledger a Transaction detail was opened from, read from its URL; null for none. */
export function readLedgerList(
  params: Record<string, string | string[] | undefined>,
): LedgerList | null {
  const accountId = params[LEDGER_LIST_PARAM];
  if (typeof accountId !== 'string' || !accountId.trim()) return null;
  const origin = openingPageOf(params);
  return {
    accountId: accountId.trim(),
    preset: ledgerPresetOf(params.period),
    ...(origin && { origin }),
  };
}

/** The Ledger's Period preset `?period=` names; none for a missing, unknown or repeated one. */
export function ledgerPresetOf(param: string | string[] | undefined): PeriodPreset | undefined {
  return isPeriodPreset(param) ? param : undefined;
}

/** The Transactions list filtered to the Account and a Ledger Period's dates. */
export function ledgerTransactionsHref(accountId: string, { from, to }: DateSpan): string {
  return transactionsHref(searchValues({ accountId, from, to }));
}
