import { z } from 'zod';
import {
  PREVIEW_KINDS,
  type PreviewKind,
  type SearchItem,
  type SearchItemKind,
} from '@/lib/search/items';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { listTransactions, type TransactionQuery } from '../transactions';

const itemSql = (kind: SearchItemKind, table: string): string =>
  `SELECT '${kind}' AS kind, id, name, NULL AS detail, NULL::uuid AS "parentId",
     false AS "isArchived" FROM ${table}`;

/**
 * Every item with a name and a page of its own, by name, archived Accounts last. Names only, in
 * one query: the shell reads it on every full page load.
 */
export async function listSearchItems(ctx: ServiceContext): Promise<SearchItem[]> {
  const { rows } = await ctx.db.query<SearchItem>(
    `SELECT * FROM (
       SELECT 'account' AS kind, a.id, a.name, b.name || ' · ' || a.currency AS detail,
         a.bank_id AS "parentId", a.archived_at IS NOT NULL AS "isArchived"
         FROM account a JOIN bank b ON b.id = a.bank_id
       UNION ALL
       SELECT 'category', c.id, c.name, g.name, g.id, false
         FROM category c JOIN category_group g ON g.id = c.group_id
       UNION ALL ${itemSql('group', 'category_group')}
       UNION ALL ${itemSql('payee', 'payee')}
       UNION ALL ${itemSql('tag', 'tag')}
       UNION ALL ${itemSql('bank', 'bank')}
       UNION ALL ${itemSql('rule', 'rule')}
       UNION ALL ${itemSql('mortgage', 'mortgage')}
       UNION ALL ${itemSql('real-estate', 'real_estate')}
       UNION ALL ${itemSql('pension-asset', 'pension_asset')}
       UNION ALL ${itemSql('life-policy', 'life_policy')}
     ) item ORDER BY "isArchived", lower(name), id`,
  );
  return rows;
}

/** A Transaction as a search result or a preview's row shows it. */
export interface TransactionHit {
  id: string;
  /** Its Payee, else its counterparty or its raw description. */
  name: string;
  /** Its Category (or how it stands without one) and its Account. */
  detail: string;
  bookingDate: string;
  amountMinor: number;
  currency: string;
}

export interface TransactionHits {
  hits: TransactionHit[];
  /** How many match, the ones left out of `hits` included. */
  total: number;
}

const MAX_HITS = 7;

async function readHits(ctx: ServiceContext, query: TransactionQuery): Promise<TransactionHits> {
  const { transactions, total } = await listTransactions(ctx, { ...query, pageSize: MAX_HITS });
  return {
    total,
    hits: transactions.map((transaction) => ({
      id: transaction.id,
      name:
        transaction.payee?.name ||
        transaction.counterpartyName ||
        transaction.rawDescription ||
        'Transaction',
      detail: `${standing(transaction)} · ${transaction.accountName}`,
      bookingDate: transaction.bookingDate,
      amountMinor: transaction.matchingSplitAmountMinor ?? transaction.amountMinor,
      currency: transaction.currency,
    })),
  };
}

type Standing = Pick<
  Awaited<ReturnType<typeof listTransactions>>['transactions'][number],
  'category' | 'splitLines' | 'transferId'
>;

function standing({ category, splitLines, transferId }: Standing): string {
  if (transferId) return 'Transfer';
  if (splitLines.length > 0) return 'Split';
  return category?.name ?? 'Unclassified';
}

/** Sizes in minor units, both ends inclusive: an amount without its sign. */
export interface SizeRange {
  min: number;
  max: number;
}

/**
 * The newest Transactions of an amount, in or out, when `size` is given and some have it; else
 * those whose bank text holds `text`, as the Transactions list searches it.
 */
export async function searchTransactions(
  ctx: ServiceContext,
  { text, size }: { text: string; size: SizeRange | null },
): Promise<TransactionHits & { matched: 'amount' | 'text' }> {
  if (size) {
    const bySize = await readHits(ctx, { sizeMin: size.min, sizeMax: size.max });
    if (bySize.total > 0) return { ...bySize, matched: 'amount' };
  }
  return { ...(await readHits(ctx, { text })), matched: 'text' };
}

/** The Transactions list's filter for each kind of item with a preview. */
const PREVIEW_FILTERS: Record<PreviewKind, keyof TransactionQuery> = {
  account: 'accountId',
  payee: 'payeeId',
  category: 'categoryId',
  group: 'groupId',
  tag: 'tagId',
};

const previewInput = z.object({
  kind: z.enum(PREVIEW_KINDS, { error: 'Nothing to preview' }),
  id: z.uuid({ error: 'Unknown item' }),
});

/** An item's newest Transactions, for the search to show before it is opened. */
export async function previewItem(
  ctx: ServiceContext,
  input: { kind: string; id: string },
): Promise<TransactionHits> {
  const { kind, id } = parseInput(previewInput, input);
  return readHits(ctx, { [PREVIEW_FILTERS[kind]]: id });
}
