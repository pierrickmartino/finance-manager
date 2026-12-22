import { MissingPrerequisite } from '@/components/missing-prerequisite';
import type { Metadata } from 'next';
import { addHref } from '@/lib/add-param';
import { presetLabel } from '@/lib/analytics/period';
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
import { GroupList } from './group-list';
import { categoriesHref, categoriesLocationOf, categoriesSearchParams } from './location';
import { CreateCategoryForm, CreateCategoryGroupForm } from './add-forms';
import { TYPE_OPTIONS } from './styles';
import { groupsByType, selectCategory, selectGroup } from './view';
import { CategoriesPrototype } from './prototype/categories-prototype';
import { VARIANTS, type VariantKey } from './prototype/model';
import { ProtoPeriodControl } from './prototype/proto-period-control';
import { PrototypeSwitcher } from './prototype/prototype-switcher';
import { toPrototype } from './prototype/to-prototype';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';

export const metadata: Metadata = { title: 'Categories · Finance Manager' };

/** How many of the selected group's (or Category's) Transactions the detail pane lists. */
const RECENT_COUNT = 10;

interface CategoriesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Category groups and Categories (spec 49-57), as master / detail, read over the page's own Period
 * (`?period=`, Last 12 months by default): the groups by type on the left, each with its total; the
 * selected group (`?group=`, else the first) on the right, with its bars by Interval stacked by
 * Category, its Categories and its latest Transactions, narrowed to one Category by `?category=`.
 * The Add button's menu adds a Category (`?add=category`) or a Category group
 * (`?add=category-group`), each in its Add drawer (ADR-0046).
 */
export default async function CategoriesPage({ searchParams }: CategoriesPageProps) {
  const ctx = await getServiceContext();
  // First run happens at setup; this covers a database set up before Categories existed.
  await seedStarterCategories(ctx);
  const today = swissToday();
  const params = await searchParams;
  const asked = categoriesLocationOf(params);
  const [groups, categoryTotals, groupTotals, fmt] = await Promise.all([
    listCategoryGroups(ctx),
    listCategoryTotals(ctx, today, asked.period),
    listCategoryGroupTotals(ctx, today, asked.period),
    getFormatter(),
  ]);
  const categories = groups.flatMap((group) => group.categories);
  const totals = new Map(categoryTotals.map((total) => [total.categoryId, total]));
  const byGroup = new Map(groupTotals.map((total) => [total.groupId, total]));
  const selected = selectGroup(groups, asked.groupId);
  const focus = selected && selectCategory(selected, asked.categoryId);
  const location = { period: asked.period, groupId: selected?.id, categoryId: focus?.id };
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

  // PROTOTYPE (see ./prototype/model.ts): `?variant=A|B|C` swaps the body, never in production.
  const isPrototyping = process.env.NODE_ENV !== 'production';
  const variant = isPrototyping
    ? VARIANTS.map(({ key }) => key).find(
        (key): key is VariantKey => key !== 'current' && key === params.variant,
      )
    : undefined;
  const prototypeGroups = variant && (await toPrototype(ctx, groups, byGroup, totals));

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <TitleRow
            aside={
              <AddButton
                choices={[
                  { kind: 'category', item: 'Category' },
                  { kind: 'category-group', item: 'Category group' },
                ]}
              />
            }
          >
            <h1 className={PAGE_TITLE_CLASS}>Categories</h1>
          </TitleRow>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-sm text-muted">
              {groups.length} group{groups.length === 1 ? '' : 's'} · {categories.length}{' '}
              {categories.length === 1 ? 'Category' : 'Categories'}
            </p>
            {/* Keyed by location, so More shows the Period read once a pick arrives. */}
            {variant ? (
              <ProtoPeriodControl variant={variant} period={asked.period} today={today} />
            ) : (
              <CategoriesPeriodControl
                key={categoriesHref(location)}
                location={location}
                today={today}
              />
            )}
          </div>
        </header>
        {variant && prototypeGroups ? (
          <PeriodPendingRegion>
            <CategoriesPrototype
              variant={variant}
              groups={prototypeGroups}
              periodLabel={presetLabel(asked.period, today)}
            />
          </PeriodPendingRegion>
        ) : (
          <PeriodPendingRegion className="grid items-start gap-6 md:grid-cols-[16rem_1fr] lg:grid-cols-[18rem_1fr]">
            <GroupList groups={groups} totals={byGroup} location={location} fmt={fmt} />
            {selected ? (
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
                isNamed={asked.groupId === selected.id}
                fmt={fmt}
              />
            ) : (
              <p className="text-sm text-muted">No Category groups yet.</p>
            )}
          </PeriodPendingRegion>
        )}
        <AddDrawer
          kind="category"
          title="Add Category"
          description="What a Transaction is classified as, within a Category group."
        >
          {selected ? (
            <CreateCategoryForm
              groups={groupsByType(groups).flatMap((section) =>
                section.groups.map((group) => ({ value: group.id, label: group.name })),
              )}
              defaultGroupId={selected.id}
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
        {isPrototyping && <PrototypeSwitcher current={variant ?? 'current'} />}
      </section>
    </PeriodPendingProvider>
  );
}
