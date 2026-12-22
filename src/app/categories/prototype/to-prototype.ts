import type { ServiceContext } from '@/server/services/context';
import type {
  CategoryGroup,
  CategoryGroupTotal,
  CategoryTotal,
  CategoryGroupType,
} from '@/server/services/categories';
import { listTransactions } from '@/server/services/transactions';
import { intervalName } from '@/lib/reporting/interval-scale';
import { periodDays } from '../edits';
import { seriesColor, upward } from '../stacked-bars';
import type { ProtoGroup, ProtoNode, ProtoTransaction } from './model';

const RECENT = 6;

type Total = CategoryTotal | CategoryGroupTotal;

function toNode(
  type: CategoryGroupType,
  { id, name }: { id: string; name: string },
  total: Total | undefined,
  color: string,
): ProtoNode {
  return {
    id,
    name,
    color,
    total: upward(type, total?.totalMinor ?? 0),
    count: total?.transactionCount ?? 0,
    intervals: (total?.intervals ?? []).map((interval) => ({
      key: interval.key,
      name: intervalName(interval),
      from: interval.from,
      to: interval.to,
      isPartial: interval.isPartial,
      value: upward(type, interval.valueMinor),
    })),
  };
}

/** PROTOTYPE: one small query per Category for its latest Transactions; fine in dev only. */
export async function toPrototype(
  ctx: ServiceContext,
  groups: readonly CategoryGroup[],
  byGroup: ReadonlyMap<string, CategoryGroupTotal>,
  byCategory: ReadonlyMap<string, CategoryTotal>,
): Promise<ProtoGroup[]> {
  const recentOf = async (categoryId: string): Promise<ProtoTransaction[]> => {
    const total = byCategory.get(categoryId);
    const days = periodDays(total?.intervals ?? []);
    if (!total?.transactionCount || !days) return [];
    const page = await listTransactions(ctx, { categoryId, ...days, pageSize: RECENT });
    return page.transactions.map((transaction) => ({
      id: transaction.id,
      date: transaction.bookingDate,
      description: transaction.payee?.name ?? (transaction.rawDescription || '(no description)'),
      account: transaction.accountName,
      amountMinor: transaction.matchingSplitAmountMinor ?? transaction.amountMinor,
      currency: transaction.currency,
    }));
  };
  // Money-out groups take the hues in order; Income stays neutral.
  const outgoing = groups.filter((group) => group.type !== 'income').map((group) => group.id);
  return Promise.all(
    groups.map(async (group) => {
      const color =
        group.type === 'income' ? 'var(--color-ink-soft)' : seriesColor(outgoing.indexOf(group.id));
      return {
        ...toNode(group.type, group, byGroup.get(group.id), color),
        type: group.type,
        categories: await Promise.all(
          group.categories.map(async (category) => ({
            ...toNode(group.type, category, byCategory.get(category.id), color),
            groupId: group.id,
            groupName: group.name,
            recent: await recentOf(category.id),
          })),
        ),
      };
    }),
  );
}
