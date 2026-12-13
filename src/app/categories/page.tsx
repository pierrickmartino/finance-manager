import type { Metadata } from 'next';
import { getServiceContext } from '@/server/app-context';
import { listCategoryGroups, seedStarterCategories } from '@/server/services/categories';
import { GroupDetail } from './group-detail';
import { GroupList } from './group-list';
import { selectGroup } from './view';
import { PAGE_TITLE_CLASS } from '@/components/surface';
// PROTOTYPE (throwaway) imports, for the redesign variants.
import type { ReactNode } from 'react';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import { presetLabel } from '@/lib/analytics/period';
import { getFormatter } from '@/server/formatter';
import type { CategoryGroup } from '@/server/services/categories';
import { swissToday } from '@/server/services/fx/dates';
import { loadProtoData, loadProtoRecent } from './prototype-data';
import { protoHref, protoLocationOf, type ProtoLocation } from './prototype-location';
import { ProtoPeriodControl } from './prototype-period-control';
import { VariantA } from './prototype-variant-a';
import { VariantB } from './prototype-variant-b';
import { VariantC } from './prototype-variant-c';

export const metadata: Metadata = { title: 'Categories · Finance Manager' };

interface CategoriesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Category groups and Categories (spec 49-57), as master / detail: the groups by type on the
 * left, the selected group (`?group=`, else the first) and its Categories on the right.
 */
export default async function CategoriesPage({ searchParams }: CategoriesPageProps) {
  const ctx = await getServiceContext();
  // First run happens at setup; this covers a database set up before Categories existed.
  await seedStarterCategories(ctx);
  const groups = await listCategoryGroups(ctx);
  const categories = groups.flatMap((group) => group.categories);
  const params = await searchParams;
  const { group: groupParam } = params;
  const selected = selectGroup(groups, typeof groupParam === 'string' ? groupParam : undefined);
  const sameType = groups.filter((group) => group.type === selected?.type);

  // PROTOTYPE (throwaway): the redesign variants, `?variant=A|B|C`; `current` is today's page.
  const location = protoLocationOf(params);
  if (location.variant !== 'current') {
    const manage = selected && (
      <GroupDetail
        group={selected}
        groups={groups}
        categories={categories}
        isFirstOfType={sameType[0]?.id === selected.id}
        isLastOfType={sameType.at(-1)?.id === selected.id}
      />
    );
    return (
      <>
        <PrototypeCategories location={location} groups={groups} manage={manage} />
        <PrototypeSwitcher variants={PROTO_VARIANTS} current={location.variant} />
      </>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className={PAGE_TITLE_CLASS}>Categories</h1>
        <p className="text-sm text-muted">
          {groups.length} group{groups.length === 1 ? '' : 's'} · {categories.length}{' '}
          {categories.length === 1 ? 'Category' : 'Categories'}
        </p>
      </header>
      <div className="grid items-start gap-6 md:grid-cols-[16rem_1fr] lg:grid-cols-[18rem_1fr]">
        <GroupList groups={groups} selectedId={selected?.id} />
        {selected ? (
          <GroupDetail
            group={selected}
            groups={groups}
            categories={categories}
            isFirstOfType={sameType[0]?.id === selected.id}
            isLastOfType={sameType.at(-1)?.id === selected.id}
          />
        ) : (
          <p className="text-sm text-muted">No Category groups yet.</p>
        )}
      </div>
      <PrototypeSwitcher variants={PROTO_VARIANTS} current="current" />
    </section>
  );
}

const PROTO_VARIANTS = [
  { key: 'A', name: 'Payees twin' },
  { key: 'B', name: 'Trend first' },
  { key: 'C', name: 'Heatmap ledger' },
  { key: 'current', name: 'Today' },
] as const;

/** PROTOTYPE (throwaway): reads the Period's numbers and renders the asked variant. */
async function PrototypeCategories({
  location: asked,
  groups,
  manage,
}: {
  location: ProtoLocation;
  groups: CategoryGroup[];
  manage: ReactNode;
}) {
  const ctx = await getServiceContext();
  const today = swissToday();
  const [data, fmt] = await Promise.all([
    loadProtoData(ctx, today, asked.period, groups),
    getFormatter(),
  ]);
  // A opens on the first group, as today; B and C open on the overview with nothing picked.
  const groupId = asked.group ?? (asked.variant === 'A' ? data.groups[0]?.id : undefined);
  const selected = data.groups.find((group) => group.id === groupId);
  const location = { ...asked, group: selected?.id };
  const focus = selected?.categories.find((category) => category.id === location.category);
  const first = data.intervals[0];
  const last = data.intervals.at(-1);
  const recent = selected
    ? await loadProtoRecent(
        ctx,
        focus ? [focus.id] : selected.categories.map((category) => category.id),
        first && last ? { from: first.from, to: last.to } : undefined,
        RECENT_COUNT,
      )
    : [];
  const Variant = { A: VariantA, B: VariantB, C: VariantC }[location.variant] ?? VariantA;
  return (
    <Variant
      data={data}
      selected={selected}
      location={location}
      periodLabel={presetLabel(location.period, today)}
      recent={recent}
      fmt={fmt}
      manage={manage}
      periodControl={
        <ProtoPeriodControl key={protoHref(location)} location={location} today={today} />
      }
    />
  );
}

const RECENT_COUNT = 10;
