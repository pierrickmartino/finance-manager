import { loadDataStart } from '@/server/services/analytics/data-start';
import { PeriodDates } from '@/components/period-dates';
import { PageHeader } from '@/components/page-header';
import { MissingPrerequisite } from '@/components/missing-prerequisite';
import type { Metadata } from 'next';
import { addHref } from '@/lib/add-param';
import { presetDates, presetLabel } from '@/lib/analytics/period';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import {
  listCategoryGroups,
  listCategoryGroupTotals,
  listCategoryTotals,
  seedStarterCategories,
} from '@/server/services/categories';
import { swissToday } from '@/server/services/fx/dates';
import { listTransactions } from '@/server/services/transactions';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { CategoriesPeriodControl } from './categories-period-control';
import { GroupDetail } from './group-detail';
import { CategoryFlow } from './category-flow';
import { categoryFlow } from './flow';
import { categoriesHref, categoriesLocationOf, categoriesSearchParams } from './location';
import { CreateCategoryForm, CreateCategoryGroupForm } from './add-forms';
import { TYPE_OPTIONS } from './styles';
import { groupsByType, selectCategory, selectGroup } from './view';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';

export const metadata: Metadata = { title: 'Categories · Finance Manager' };

/** How many of the selected group's (or Category's) Transactions the detail pane lists. */
const RECENT_COUNT = 10;

interface CategoriesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Category groups and Categories (spec 49-57), read over the page's own Period (`?period=`, Last 12
 * months by default): a flow from the money in to the groups it went to (ADR-0051); under it the
 * open group (`?group=`, none by default), with its bars by Interval stacked by Category, its
 * Categories and its latest Transactions, narrowed to one Category by `?category=`.
 * The Add button's menu adds a Category (`?add=category`) or a Category group
 * (`?add=category-group`), each in its Add drawer (ADR-0046).
 */
export default async function CategoriesPage({ searchParams }: CategoriesPageProps) {
  const ctx = await getServiceContext();
  // First run happens at setup; this covers a database set up before Categories existed.
  await seedStarterCategories(ctx);
  const today = swissToday();
  const asked = categoriesLocationOf(await searchParams);
  const [groups, categoryTotals, groupTotals, dataStart, fmt] = await Promise.all([
    listCategoryGroups(ctx),
    listCategoryTotals(ctx, today, asked.period),
    listCategoryGroupTotals(ctx, today, asked.period),
    loadDataStart(ctx),
    getFormatter(),
  ]);
  const categories = groups.flatMap((group) => group.categories);
  const datesOf = presetDates(today, dataStart.firstTransaction, fmt.date);
  const totals = new Map(categoryTotals.map((total) => [total.categoryId, total]));
  const byGroup = new Map(groupTotals.map((total) => [total.groupId, total]));
  const selected = selectGroup(groups, asked.groupId);
  const focus = selected && selectCategory(selected, asked.categoryId);
  const location = { period: asked.period, groupId: selected?.id, categoryId: focus?.id };
  /** The group the Add drawer starts with: the open one, else the first. */
  const addTo = selected ?? groups[0];
  const sameType = groups.filter((group) => group.type === selected?.type);
  const dates = selected && byGroup.get(selected.id)?.intervals;
  const recent =
    selected && dates?.length
      ? (
          await listTransactions(ctx, {
            ...(focus ? { categoryId: focus.id } : { groupId: selected.id }),
            from: dates[0]!.from,
            to: dates.at(-1)!.to,
            pageSize: RECENT_COUNT,
          })
        ).transactions
      : [];

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <PageHeader
          title="Categories"
          context={
            <>
              <PeriodDates dates={datesOf[location.period]} presetDates={datesOf} />
              <p>
                {groups.length} group{groups.length === 1 ? '' : 's'} · {categories.length}{' '}
                {categories.length === 1 ? 'Category' : 'Categories'}
              </p>
            </>
          }
          // Keyed by location, so More shows the Period read once a pick arrives.
          period={
            <CategoriesPeriodControl
              key={categoriesHref(location)}
              location={location}
              today={today}
            />
          }
          primary={
            <AddButton
              choices={[
                { kind: 'category', item: 'Category' },
                { kind: 'category-group', item: 'Category group' },
              ]}
            />
          }
        />
        <PeriodPendingRegion className="flex flex-col gap-6">
          {groups.length > 0 ? (
            <CategoryFlow flow={categoryFlow(groups, byGroup, totals)} location={location} />
          ) : (
            <p className="text-sm text-muted">No Category groups yet.</p>
          )}
          {selected && (
            // Keyed by group: its forms' fields (the Edit group menu's name and Type) start from
            // this group's values, never the group read before it.
            <GroupDetail
              key={selected.id}
              group={selected}
              groups={groups}
              categories={categories}
              isFirstOfType={sameType[0]?.id === selected.id}
              isLastOfType={sameType.at(-1)?.id === selected.id}
              groupTotal={byGroup.get(selected.id)}
              totals={totals}
              focus={focus}
              periodLabel={presetLabel(location.period, today)}
              recent={recent}
              location={location}
              fmt={fmt}
            />
          )}
        </PeriodPendingRegion>
        <AddDrawer
          kind="category"
          title="Add Category"
          description="What a Transaction is classified as, within a Category group."
        >
          {addTo ? (
            <CreateCategoryForm
              groups={groupsByType(groups).flatMap((section) =>
                section.groups.map((group) => ({ value: group.id, label: group.name })),
              )}
              defaultGroupId={addTo.id}
            />
          ) : (
            <MissingPrerequisite
              href={addHref('/categories', categoriesSearchParams(location), 'category-group')}
              action="Add a Category group"
              after="first."
            >
              A Category sits in a Category group, and there is none yet.
            </MissingPrerequisite>
          )}
        </AddDrawer>
        <AddDrawer
          kind="category-group"
          title="Add Category group"
          description="Gathers Categories of one type: Income, Expense or Capital."
        >
          <CreateCategoryGroupForm types={TYPE_OPTIONS} />
        </AddDrawer>
      </section>
    </PeriodPendingProvider>
  );
}
