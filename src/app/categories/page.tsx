import type { Metadata } from 'next';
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
import { categoriesHref, categoriesLocationOf } from './location';
import { selectCategory, selectGroup } from './view';
import { PAGE_TITLE_CLASS } from '@/components/surface';
// PROTOTYPE — throwaway 3-column variants (`?variant=`); see ./_prototype/shared.tsx.
import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import {
  PROTOTYPE_VARIANTS,
  VARIANT_COOKIE,
  VARIANT_NAMES,
  variantOf,
  type PrototypeVariant,
} from './_prototype/shared';
import { VariantA } from './_prototype/variant-a';
import { VariantB } from './_prototype/variant-b';
import { VariantC } from './_prototype/variant-c';

export const metadata: Metadata = { title: 'Categories · Finance Manager' };

/** How many of the selected group's (or Category's) Transactions the detail pane lists. */
const RECENT_COUNT = 10;
/** PROTOTYPE: how many the 3-column variants list in their middle column. */
const PROTOTYPE_COUNT = 100;
const IS_PROTOTYPING = process.env.NODE_ENV !== 'production';

interface CategoriesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Category groups and Categories (spec 49-57), as master / detail, read over the page's own Period
 * (`?period=`, Last 12 months by default): the groups by type on the left, each with its total; the
 * selected group (`?group=`, else the first) on the right, with its bars by Interval stacked by
 * Category, its Categories and its latest Transactions, narrowed to one Category by `?category=`.
 */
export default async function CategoriesPage({ searchParams }: CategoriesPageProps) {
  const ctx = await getServiceContext();
  // First run happens at setup; this covers a database set up before Categories existed.
  await seedStarterCategories(ctx);
  const today = swissToday();
  const params = await searchParams;
  const asked = categoriesLocationOf(params);
  const variant: PrototypeVariant = IS_PROTOTYPING
    ? (variantOf(params.variant) ?? variantOf((await cookies()).get(VARIANT_COOKIE)?.value) ?? 'A')
    : 'current';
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
  const page =
    selected && dates?.length
      ? await listTransactions(ctx, {
          ...(focus ? { categoryId: focus.id } : { groupId: selected.id }),
          from: dates[0]!.from,
          to: dates.at(-1)!.to,
          pageSize: variant === 'current' ? RECENT_COUNT : PROTOTYPE_COUNT,
        })
      : undefined;
  const recent = page?.transactions ?? [];
  const switcher = IS_PROTOTYPING && (
    <Suspense>
      <PrototypeSwitcher
        variants={PROTOTYPE_VARIANTS}
        current={variant}
        names={VARIANT_NAMES}
        cookieName={VARIANT_COOKIE}
      />
    </Suspense>
  );
  const Variant = { A: VariantA, B: VariantB, C: VariantC, current: undefined }[variant];

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div>
            <h1 className={PAGE_TITLE_CLASS}>Categories</h1>
            <p className="text-sm text-muted">
              {groups.length} group{groups.length === 1 ? '' : 's'} · {categories.length}{' '}
              {categories.length === 1 ? 'Category' : 'Categories'}
            </p>
          </div>
          {/* Keyed by location, so More shows the Period read once a pick arrives. */}
          <CategoriesPeriodControl
            key={categoriesHref(location)}
            location={location}
            today={today}
          />
        </header>
        {Variant ? (
          <PeriodPendingRegion>
            <Variant
              groups={groups}
              selected={selected}
              focus={focus}
              totals={totals}
              groupTotals={byGroup}
              transactions={recent}
              transactionTotal={page?.total ?? 0}
              location={location}
              periodLabel={presetLabel(location.period, today)}
              variant={variant}
              fmt={fmt}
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
        {switcher}
      </section>
    </PeriodPendingProvider>
  );
}
