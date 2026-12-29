import {
  accountHref,
  ledgerAfterDeleteHref,
  ledgerDetailHref,
  readLedgerList,
  type LedgerList,
} from '@/lib/accounts/links';
import type { NumberFormat } from '@/lib/format';
import { locateInAccountLedger } from '@/server/services/accounts/ledger-locate';
import type { ServiceContext } from '@/server/services/context';
import { NotFoundError, ValidationError } from '@/server/services/errors';
import {
  locateTransaction,
  type LedgerPlace,
  type TransactionPlace,
} from '@/server/services/transactions';
import {
  readDetailList,
  readTransactionSearch,
  transactionDetailHref,
  transactionsAfterDeleteHref,
  transactionsBackHref,
  type ListValues,
  type TransactionSearch,
} from '../search';

/**
 * The list a Transaction detail steps through (ADR-0013), the Transactions list or an Account's
 * Ledger, as its URL carries it. Plain data, so a Server Action can be bound to it.
 */
export type DetailListRef =
  { kind: 'transactions'; values: ListValues | null } | { kind: 'ledger'; ledger: LedgerList };

/** Where a Transaction sits in its list: what every list kind knows of it. */
export type ListPlace = LedgerPlace;

/**
 * The list a Transaction detail was opened from, with what the detail needs of it: where it
 * sits in it, and the links back to it, through it and, after a delete, to what is left.
 */
export interface DetailList<Place extends ListPlace = ListPlace> {
  ref: DetailListRef;
  /** The list's name, for its navigation landmark: "Transactions list", "Ledger". */
  name: string;
  /** The back link's words: "← Transactions", "← Ledger". */
  backLabel: string;
  /** Where the Transaction `id` sits in the list; null without one it can be placed in. */
  locate(ctx: ServiceContext, id: string): Promise<Place | null>;
  /** Back to the list from the Transaction detail of `id`, with a Transaction open in its drawer. */
  backHref(id: string, place: Place | null): string;
  /** The Transaction detail of `id` within the same list: a neighbour or a Transfer's other side. */
  detailHref(id: string): string;
  /** Where deleting a Transaction returns to; `place` is where it sat before the delete. */
  afterDeleteHref(place: Place | null): string;
}

/**
 * The Transactions list (`search`, null for a bare detail). Its filters may not read or validate:
 * the Transaction then has no place, and the back link opens the list's first page.
 */
export function transactionsDetailList(
  search: TransactionSearch | null,
): DetailList<TransactionPlace> {
  const values = search?.values ?? null;
  return {
    ref: { kind: 'transactions', values },
    name: 'Transactions list',
    backLabel: 'Transactions',
    locate: async (ctx, id) => {
      if (!search?.query) return null;
      try {
        return await locateTransaction(ctx, search.query, id);
      } catch (error: unknown) {
        if (error instanceof ValidationError) return null;
        throw error;
      }
    },
    backHref: (id, place) => transactionsBackHref(values, place, id),
    detailHref: (id) => transactionDetailHref(id, values),
    afterDeleteHref: (place) => transactionsAfterDeleteHref(values, place),
  };
}

/**
 * An Account's Ledger over its Period preset: back to it with the Transaction open in the drawer,
 * Period kept. A Ledger of an Account that doesn't exist places no Transaction.
 */
export function ledgerDetailList(ledger: LedgerList): DetailList<LedgerPlace> {
  const ledgerHref = (selected?: string) =>
    accountHref(ledger.accountId, {
      period: ledger.preset,
      selected,
      tile: 'ledger',
      origin: ledger.origin,
    });
  return {
    ref: { kind: 'ledger', ledger },
    name: 'Ledger',
    backLabel: 'Ledger',
    locate: async (ctx, id) => {
      try {
        return await locateInAccountLedger(ctx, ledger, id);
      } catch (error: unknown) {
        // An unknown Account; an unknown Transaction is the detail's own Not found.
        if (error instanceof ValidationError || error instanceof NotFoundError) return null;
        throw error;
      }
    },
    backHref: (id) => ledgerHref(id),
    detailHref: (id) => ledgerDetailHref(id, ledger),
    afterDeleteHref: (place) => ledgerAfterDeleteHref(ledger, place),
  };
}

/** The list a Transaction detail's URL carries: a Ledger, else the Transactions list, if any. */
export function readDetailListOf(
  params: Record<string, string | string[] | undefined>,
  numberFormat: NumberFormat,
): DetailList {
  const ledger = readLedgerList(params);
  return ledger
    ? ledgerDetailList(ledger)
    : transactionsDetailList(readDetailList(params, numberFormat));
}

/** The list a Server Action was bound to, read again as its URL would be. */
export function detailListOf(ref: DetailListRef, numberFormat: NumberFormat): DetailList {
  if (ref.kind === 'ledger') return ledgerDetailList(ref.ledger);
  if (!ref.values) return transactionsDetailList(null);
  const { origin, ...filters } = ref.values;
  const search = readTransactionSearch(filters, numberFormat);
  return transactionsDetailList({ ...search, values: { ...search.values, origin } });
}
