import 'server-only';
import { getServiceContext } from '@/server/app-context';
import type { SearchEntry } from './search-model';

/** PROTOTYPE. The newest Transactions the whole index is sent with; the real one would query. */
const TRANSACTION_LIMIT = 500;

/**
 * PROTOTYPE: throwaway. Everything the shell's search and breadcrumbs can name, read once per full
 * page load by raw, read-only SQL (no service, no paging) and filtered in the browser.
 */
export async function loadSearchIndex(): Promise<SearchEntry[]> {
  const { db } = await getServiceContext();
  const { rows } = await db.query<{ entry: SearchEntry }>(
    `SELECT jsonb_build_object('kind', 'account', 'id', a.id, 'label', a.name,
        'detail', b.name || ' · ' || a.currency, 'href', '/accounts/' || a.id) AS entry
       FROM account a JOIN bank b ON b.id = a.bank_id WHERE a.archived_at IS NULL
     UNION ALL
     SELECT jsonb_build_object('kind', 'payee', 'id', id, 'label', name, 'detail', 'Payee',
        'href', '/payees?payee=' || id) FROM payee
     UNION ALL
     SELECT jsonb_build_object('kind', 'category', 'id', c.id, 'label', c.name, 'detail', g.name,
        'href', '/categories?group=' || g.id || '&category=' || c.id, 'groupId', g.id)
       FROM category c JOIN category_group g ON g.id = c.group_id
     UNION ALL
     SELECT jsonb_build_object('kind', 'group', 'id', id, 'label', name, 'detail', 'Category group',
        'href', '/categories?group=' || id) FROM category_group
     UNION ALL
     SELECT jsonb_build_object('kind', 'tag', 'id', id, 'label', name, 'detail', 'Tag',
        'href', '/tags?tag=' || id) FROM tag
     UNION ALL
     SELECT jsonb_build_object('kind', 'bank', 'id', id, 'label', name, 'detail', 'Bank',
        'href', '/banks?bank=' || id) FROM bank
     UNION ALL
     SELECT jsonb_build_object('kind', 'rule', 'id', id, 'label', name, 'detail', 'Rule',
        'href', '/rules?rule=' || id) FROM rule
     UNION ALL
     SELECT jsonb_build_object('kind', 'mortgage', 'id', id, 'label', name, 'detail', 'Mortgage',
        'href', '/mortgages/' || id) FROM mortgage
     UNION ALL
     (SELECT jsonb_build_object('kind', 'transaction', 'id', t.id,
        'label', coalesce(p.name, t.counterparty_name, t.raw_description, 'Transaction'),
        'detail', coalesce(c.name, 'Unclassified') || ' · ' || a.name,
        'href', '/transactions/' || t.id, 'text', t.search_text, 'date', t.booking_date::text,
        'amountMinor', t.amount_minor, 'currency', t.currency, 'accountId', t.account_id,
        'payeeId', t.payee_id, 'categoryId', t.category_id, 'groupId', c.group_id,
        'bankId', a.bank_id,
        'tagIds', (SELECT jsonb_agg(tag_id) FROM transaction_tag WHERE transaction_id = t.id))
       FROM "transaction" t JOIN account a ON a.id = t.account_id
       LEFT JOIN payee p ON p.id = t.payee_id LEFT JOIN category c ON c.id = t.category_id
      ORDER BY t.booking_date DESC, t.entry_order DESC LIMIT $1)`,
    [TRANSACTION_LIMIT],
  );
  return rows.map((row) => row.entry);
}
