import { z } from 'zod';
import type { ServiceContext } from '../context';
import { NotFoundError, parseInput } from '../errors';
import { loadClassifications, type Classification } from './classification';
import { SELECT_TRANSACTION, type Transaction } from './model';
import {
  filterConditions,
  matchingSplitAmountSql,
  transactionQueryInput,
  type TransactionQuery,
} from './query';

export type { Transaction } from './model';
export {
  CLASSIFICATION_FIELD_LABELS,
  CLASSIFICATION_FIELDS,
  editClassification,
  getClassification,
  unlockFields,
  type Classification,
  type ClassificationChanges,
  type ClassificationField,
  type SplitLine,
} from './classification';
export { removeSplit, splitTransaction, type SplitLineInput } from './split';
export { suggestClassification, type ClassificationSuggestion } from './suggest';
export {
  locateInLedger,
  locateTransaction,
  type LedgerListQuery,
  type LedgerPlace,
  type TransactionPlace,
} from './locate';
export { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, type TransactionQuery } from './query';

/** A Transaction as the list shows it: with the name of its Account and its classification. */
export interface TransactionListItem extends Transaction {
  accountName: string;
  payee: Classification['payee'];
  category: Classification['category'];
  tags: Classification['tags'];
  /** Its Split lines in their order; empty when it is not split (then `category` holds it). */
  splitLines: Classification['splitLines'];
  /**
   * When the list is filtered by a Category, its group or type, a Payee or a Tag and the
   * Transaction is split: the summed amount of its Split lines meeting all these filters, the
   * part of it that belongs there. Null otherwise.
   */
  matchingSplitAmountMinor: number | null;
}

type ClassificationKey = 'payee' | 'category' | 'tags' | 'splitLines';
type TransactionRow = Omit<TransactionListItem, ClassificationKey>;

/** Adds the Payee, Category, Tags and Split lines to rows read with SELECT_TRANSACTION. */
async function withClassification<T extends TransactionRow>(
  ctx: ServiceContext,
  rows: T[],
): Promise<(T & Pick<TransactionListItem, ClassificationKey>)[]> {
  const classifications = new Map(
    (
      await loadClassifications(
        ctx.db,
        rows.map((row) => row.id),
      )
    ).map((c) => [c.transactionId, c]),
  );
  return rows.map((row) => {
    const classification = classifications.get(row.id);
    return {
      ...row,
      payee: classification?.payee ?? null,
      category: classification?.category ?? null,
      tags: classification?.tags ?? [],
      splitLines: classification?.splitLines ?? [],
    };
  });
}

export interface TransactionPage {
  transactions: TransactionListItem[];
  /** Transactions matching the filters, across all pages. */
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  /**
   * What the matching Transactions add up to, on every page: one sum per currency (money in
   * less money out), by currency code. Under a Category, Payee or Tag filter a split Transaction
   * counts its matching Split lines, as its row shows and the CSV export writes.
   */
  totals: CurrencyTotal[];
}

/** A sum of amounts in one currency, in its minor units. */
export interface CurrencyTotal {
  currency: string;
  amountMinor: number;
}

/** A Transaction with what its detail view shows around it. */
export interface TransactionDetail extends TransactionListItem {
  /** The Import that brought it in; null for a Manual transaction. */
  import: { id: string; fileName: string; importedAt: Date } | null;
}

const FROM_LIST = `FROM "transaction" t JOIN account a ON a.id = t.account_id`;

interface ListSqlParts {
  /** SQL of `matchingSplitAmountMinor`; NULL outside a filtered list. */
  matchingAmount?: string;
  extraColumns?: string;
  extraJoins?: string;
}

/** SELECT_TRANSACTION plus the Account name, the matching amount and any extra columns and joins. */
function transactionListSql({
  matchingAmount = 'NULL::bigint',
  extraColumns = '',
  extraJoins = '',
}: ListSqlParts = {}): string {
  const from = `, a.name AS "accountName", ${matchingAmount} AS "matchingSplitAmountMinor"
    ${extraColumns} ${FROM_LIST} ${extraJoins}`;
  // A function, as a replacement string would read the `$n` placeholders as its own patterns.
  return SELECT_TRANSACTION.replace('FROM "transaction" t', () => from);
}

/** Transactions matching every filter, newest booking date first, one page at a time. */
export async function listTransactions(
  ctx: ServiceContext,
  query: TransactionQuery = {},
): Promise<TransactionPage> {
  const input = parseInput(transactionQueryInput, query);
  const { page, pageSize } = input;
  const where = filterConditions(input);
  const matching = matchingSplitAmountSql(input, where.params.length + 1);
  const params = [...where.params, ...matching.params];
  const limit = params.length + 1;
  const [count, sums, rows] = await Promise.all([
    ctx.db.query<{ total: number }>(
      `SELECT count(*)::int AS total ${FROM_LIST} ${where.sql}`,
      where.params,
    ),
    ctx.db.query<CurrencyTotal>(
      `SELECT t.currency, sum(coalesce(${matching.sql}, t.amount_minor))::bigint AS "amountMinor" ${FROM_LIST} ${where.sql}
       GROUP BY t.currency ORDER BY t.currency`,
      params,
    ),
    ctx.db.query<TransactionRow>(
      `${transactionListSql({ matchingAmount: matching.sql })} ${where.sql}
       ORDER BY t.booking_date DESC, t.entry_order DESC
       LIMIT $${limit} OFFSET $${limit + 1}`,
      [...params, pageSize, (page - 1) * pageSize],
    ),
  ]);
  const total = count.rows[0]?.total ?? 0;
  return {
    transactions: await withClassification(ctx, rows.rows),
    total,
    page,
    pageSize,
    pageCount: Math.ceil(total / pageSize),
    totals: sums.rows,
  };
}

/** The list items of the given Transactions, in the order of `ids` (unknown ids are skipped). */
export async function listTransactionsByIds(
  ctx: ServiceContext,
  ids: readonly string[],
): Promise<TransactionListItem[]> {
  if (ids.length === 0) return [];
  const rows = await ctx.db.query<TransactionRow>(
    `${transactionListSql()} WHERE t.id = ANY($1::uuid[])`,
    [ids],
  );
  const byId = new Map(rows.rows.map((row) => [row.id, row]));
  const ordered = ids.flatMap((id) => byId.get(id) ?? []);
  return withClassification(ctx, ordered);
}

const transactionId = z.uuid();

/** One Transaction with its Account name and source Import. */
export async function getTransaction(ctx: ServiceContext, id: string): Promise<TransactionDetail> {
  const notFound = new NotFoundError('Transaction not found');
  if (!transactionId.safeParse(id).success) throw notFound;
  const result = await ctx.db.query<Omit<TransactionDetail, ClassificationKey>>(
    `${transactionListSql({
      extraColumns: `, CASE WHEN i.id IS NULL THEN NULL ELSE json_build_object(
           'id', i.id, 'fileName', i.file_name, 'importedAt', i.imported_at) END AS "import"`,
      extraJoins: 'LEFT JOIN import i ON i.id = t.import_id',
    })}
     WHERE t.id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) throw notFound;
  const [transaction] = await withClassification(ctx, [row]);
  const { import: source } = transaction!;
  return {
    ...transaction!,
    import: source && { ...source, importedAt: new Date(source.importedAt) },
  };
}
