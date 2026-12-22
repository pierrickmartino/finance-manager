import 'server-only';
import type { ServiceContext } from '@/server/services/context';
import type { listRules } from '@/server/services/rules';
import type { RuleNames } from '../describe';
import type { RuleDetailRule } from '../rule-detail';
import type { ProtoData, ProtoTransaction } from './model';

const SAMPLE_SIZE = 300;

/** PROTOTYPE: the page's own Rules plus the latest Transactions outside a Transfer. */
export async function toPrototype(
  ctx: ServiceContext,
  rules: Awaited<ReturnType<typeof listRules>>,
  rows: readonly RuleDetailRule[],
  names: RuleNames,
): Promise<ProtoData> {
  const { rows: transactions } = await ctx.db.query<ProtoTransaction>(
    `SELECT t.id, t.raw_description AS "description", t.counterparty_name AS "counterpartyName",
            t.amount_minor::float8 AS "amountMinor", t.currency,
            t.booking_date::text AS "bookingDate", t.account_id AS "accountId"
       FROM transaction t
      WHERE t.transfer_id IS NULL
      ORDER BY t.booking_date DESC, t.id LIMIT $1`,
    [SAMPLE_SIZE],
  );
  const name = (from: ReadonlyMap<string, string>, id: string) => from.get(id) ?? '(deleted)';
  return {
    transactions,
    rules: rules.map((rule, index) => {
      const row = rows[index]!;
      const { payeeId, categoryId, tagIds } = rule.actions;
      return {
        id: rule.id,
        name: rule.name,
        enabled: rule.enabled,
        conditions: rule.conditions,
        words: row.conditions,
        actions: rule.actions,
        grouping: row.grouping,
        matchCount: row.matchCount,
        parts: [
          ...(payeeId
            ? [{ kind: 'payee' as const, id: payeeId, name: name(names.payees, payeeId) }]
            : []),
          ...(categoryId
            ? [
                {
                  kind: 'category' as const,
                  id: categoryId,
                  name: name(names.categories, categoryId),
                },
              ]
            : []),
          ...tagIds.map((id) => ({ kind: 'tag' as const, id, name: name(names.tags, id) })),
        ],
      };
    }),
  };
}
