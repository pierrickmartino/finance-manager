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
import type { TransactionSearch } from '../search';
import { locateInList } from './locate-in-list';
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
 * Loads the Transaction `id` with what its detail shows, placed in `listSearch` (the list it was
 * opened from, if any). Null when there is no such Transaction.
 */
export async function loadTransactionView(
  ctx: ServiceContext,
  id: string,
  listSearch: TransactionSearch | null,
): Promise<TransactionView | null> {
  let transaction: TransactionDetail;
  try {
    transaction = await getTransaction(ctx, id);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
  const side = transactionSide(id);
  const [history, place, classification, groups, payees, tags, counterpart, lineTransfers] =
    await Promise.all([
      listHistory(ctx, { entityType: 'transaction', entityId: id }),
      locateInList(ctx, listSearch, id),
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
  };
}
