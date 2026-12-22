import type { PeriodPreset } from '@/lib/analytics/period';
import { createCategory, createCategoryGroup, type Category } from '@/server/services/categories';
import type { ServiceContext } from '@/server/services/context';
import { getTagReport, type TagReport } from '@/server/services/tags';

/** The Tags tests' today: Last 12 months is 21 Mar 2024 to 20 Mar 2025. */
export const TODAY = '2025-03-20';

/** A Tag's report over a Period ending today, All time by default. */
export function reportOf(
  ctx: ServiceContext,
  tagId: string,
  preset: PeriodPreset = 'all-time',
): Promise<TagReport> {
  return getTagReport(ctx, TODAY, preset, tagId);
}

/** An Expense Category, "Home › Works", for Split lines (every line needs one). */
export async function expenseCategory(ctx: ServiceContext): Promise<Category> {
  const group = await createCategoryGroup(ctx, { name: 'Home', type: 'expense' });
  return createCategory(ctx, { groupId: group.id, name: 'Works' });
}
