import type { CategoryGroup } from '@/server/services/categories';
import type { ServiceContext } from '@/server/services/context';
import { NotFoundError } from '@/server/services/errors';
import { listCategoryGroups } from '@/server/services/categories';
import { listHistory, type HistoryEntry } from '@/server/services/history';
import { listPayees, type Payee } from '@/server/services/payees';
import { listTags, type Tag } from '@/server/services/tags';
import {
  getClassification,
  getTransaction,
  type Classification,
  type LedgerPlace,
  type TransactionDetail,
  type TransactionPlace,
} from '@/server/services/transactions';
import {
  getTransferCounterpart,
  listLinkOptions,
  splitLineSide,
  transactionSide,
  type TransferSideView,
} from '@/server/services/transfers';
import type { LedgerList } from '@/lib/accounts/links';
import type { TransactionSearch } from '../search';
import { locateInLedgerList, locateInList } from './locate-in-list';
import type { LineTransfers } from './split-section';

/**
 * Everything a Transaction detail shows, on its page or in the Transaction drawer: the
 * Transaction, its classification, Split lines and Transfer, its History, the choices its forms
 * offer, and its place in the Transactions list it was opened from (null without one).
 */
export interface TransactionView {
  transaction: TransactionDetail;
  classification: Classification;
  history: HistoryEntry[];
  /** The other side of its Transfer, when it is one as a whole. */
  counterpart: TransferSideView | null;
  /** What it may be linked with as a whole: none once linked, or once split (ADR-0005). */
  linkOptions: TransferSideView[];
  lineTransfers: LineTransfers;
  groups: CategoryGroup[];
  payees: Payee[];
  tags: Tag[];
  place: TransactionPlace | null;
  /** Its place in the Ledger it was opened from (null without one). */
  ledgerPlace: LedgerPlace | null;
}

/** The list a Transaction detail was opened from: the Transactions list or a Ledger. */
export type DetailList = TransactionSearch | LedgerList;

function isLedgerList(list: DetailList | null): list is LedgerList {
  return list !== null && 'accountId' in list;
}

/** Each Split line's other side when it is a Transfer side, else what it may be linked with. */
async function loadLineTransfers(
  ctx: ServiceContext,
  transaction: TransactionDetail,
): Promise<LineTransfers> {
  const entries = await Promise.all(
    transaction.splitLines.map(async (line) => {
      const side = splitLineSide(line.id);
      const counterpart = line.transferId ? await getTransferCounterpart(ctx, side) : null;
      const options = line.transferId ? [] : await listLinkOptions(ctx, side);
      return [line.id, { counterpart, options }] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/**
 * Loads the Transaction `id` with what its detail shows, placed in `list` (the Transactions list
 * or the Ledger it was opened from, if any). Null when there is no such Transaction.
 */
export async function loadTransactionView(
  ctx: ServiceContext,
  id: string,
  list: DetailList | null,
): Promise<TransactionView | null> {
  let transaction: TransactionDetail;
  try {
    transaction = await getTransaction(ctx, id);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
  const side = transactionSide(id);
  const ledger = isLedgerList(list) ? list : null;
  const listSearch = isLedgerList(list) ? null : list;
  const [
    history,
    place,
    ledgerPlace,
    classification,
    groups,
    payees,
    tags,
    counterpart,
    lineTransfers,
  ] = await Promise.all([
    listHistory(ctx, { entityType: 'transaction', entityId: id }),
    locateInList(ctx, listSearch, id),
    locateInLedgerList(ctx, ledger, id),
    getClassification(ctx, id),
    listCategoryGroups(ctx),
    listPayees(ctx),
    listTags(ctx),
    getTransferCounterpart(ctx, side),
    loadLineTransfers(ctx, transaction),
  ]);
  const canLinkWhole = !counterpart && transaction.splitLines.length === 0;
  return {
    transaction,
    classification,
    history,
    counterpart,
    linkOptions: canLinkWhole ? await listLinkOptions(ctx, side) : [],
    lineTransfers,
    groups,
    payees,
    tags,
    place,
    ledgerPlace,
  };
}
