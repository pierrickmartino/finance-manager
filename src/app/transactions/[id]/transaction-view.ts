import { isTelling } from '@/app/history/describe';
import type { CategoryGroup } from '@/server/services/categories';
import type { ServiceContext } from '@/server/services/context';
import { NotFoundError } from '@/server/services/errors';
import { listCategoryGroups } from '@/server/services/categories';
import { listHistory, type HistoryEntry } from '@/server/services/history';
import { loadHistoryItems, type HistoryItems } from '@/server/services/history/items';
import { listTrancheChoices, type TrancheChoice } from '@/server/services/mortgages';
import { listPayees, type Payee } from '@/server/services/payees';
import { listTags, type Tag } from '@/server/services/tags';
import {
  getClassification,
  getTransaction,
  suggestClassification,
  type Classification,
  type ClassificationSuggestion,
  type TransactionDetail,
} from '@/server/services/transactions';
import {
  getTransferCounterpart,
  listLinkOptions,
  splitLineSide,
  transactionSide,
  type TransferSideView,
} from '@/server/services/transfers';
import type { DetailList, ListPlace } from './detail-list';
import type { LineTransfers } from './split-section';

/**
 * Everything a Transaction detail shows, on its page or in the Transaction drawer: the
 * Transaction, its classification, Split lines and Transfer, its History, the choices its forms
 * offer, and its place in the list it was opened from (null without one).
 */
export interface TransactionView<Place extends ListPlace = ListPlace> {
  transaction: TransactionDetail;
  classification: Classification;
  history: HistoryEntry[];
  /** Every item its History names. */
  historyItems: HistoryItems;
  /** The other side of its Transfer, when it is one as a whole. */
  counterpart: TransferSideView | null;
  /** What it may be linked with as a whole: none once linked, or once split (ADR-0005). */
  linkOptions: TransferSideView[];
  lineTransfers: LineTransfers;
  groups: CategoryGroup[];
  payees: Payee[];
  tags: Tag[];
  /** The Tranches it, or a Split line, may name: as Mortgage interest, or the one it repays. */
  tranches: TrancheChoice[];
  /** Its place in the list it was opened from: the Transactions list or a Ledger. */
  place: Place | null;
  /** What look-alike Transactions were classified as, while it lacks a Payee or Category. */
  suggestion: ClassificationSuggestion | null;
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

/** The Transaction's History entries that say something, and the items they name. */
async function loadHistory(
  ctx: ServiceContext,
  id: string,
): Promise<Pick<TransactionView, 'history' | 'historyItems'>> {
  const entries = await listHistory(ctx, { entityType: 'transaction', entityId: id });
  const history = entries.filter(isTelling);
  return { history, historyItems: await loadHistoryItems(ctx, history) };
}

/**
 * Loads the Transaction `id` with what its detail shows, placed in `list` (the Transactions list
 * or the Ledger it was opened from). Null when there is no such Transaction.
 */
export async function loadTransactionView<Place extends ListPlace>(
  ctx: ServiceContext,
  id: string,
  list: DetailList<Place>,
): Promise<TransactionView<Place> | null> {
  let transaction: TransactionDetail;
  try {
    transaction = await getTransaction(ctx, id);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
  const side = transactionSide(id);
  const [
    history,
    place,
    classification,
    groups,
    payees,
    tags,
    tranches,
    counterpart,
    lineTransfers,
  ] = await Promise.all([
    loadHistory(ctx, id),
    list.locate(ctx, id),
    getClassification(ctx, id),
    listCategoryGroups(ctx),
    listPayees(ctx),
    listTags(ctx),
    listTrancheChoices(ctx, { currency: transaction.currency }),
    getTransferCounterpart(ctx, side),
    loadLineTransfers(ctx, transaction),
  ]);
  const canLinkWhole = !counterpart && transaction.splitLines.length === 0;
  const isMissingSome =
    !classification.payee || (!classification.category && transaction.splitLines.length === 0);
  return {
    transaction,
    classification,
    ...history,
    counterpart,
    linkOptions: canLinkWhole ? await listLinkOptions(ctx, side) : [],
    lineTransfers,
    groups,
    payees,
    tags,
    tranches,
    place,
    suggestion: isMissingSome ? await suggestClassification(ctx, id) : null,
  };
}
