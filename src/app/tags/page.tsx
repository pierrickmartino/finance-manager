import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { presetLabel, type PeriodPreset } from '@/lib/analytics/period';
import { orderBySpend } from '@/lib/spend-order';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import type { ServiceContext } from '@/server/services/context';
import { swissToday } from '@/server/services/fx/dates';
import {
  getTagDates,
  getTagReport,
  listTags,
  listTagTotals,
  type Tag,
} from '@/server/services/tags';
import { listTransactions } from '@/server/services/transactions';
import { CreateTagForm } from './create-tag-form';
import { tagsLocationOf } from '@/lib/tags/location';
import { TagDetail } from './tag-detail';
import { TagList } from './tag-list';
import { TagsHeader } from './tags-header';
import { filterTags, selectTag } from './view';
import { AddDrawer } from '@/components/add-drawer';
import { VARIANTS, type VariantKey } from './prototype/model';
import { ProtoPeriodControl } from './prototype/proto-period-control';
import { PrototypeSwitcher } from './prototype/prototype-switcher';
import { TagsPrototype } from './prototype/tags-prototype';
import { toPrototype } from './prototype/to-prototype';

export const metadata: Metadata = { title: 'Tags · Finance Manager' };

/** How many of the selected Tag's Transactions the detail pane lists. */
const RECENT_COUNT = 10;

interface TagsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The managed list of Tags (spec 58-59), as master / detail, read over the page's own Period
 * (`?period=`, All time by default): the Tags on the left, A-Z or by largest spend in the Period
 * (`?sort=spend`) and filtered by `?q=`, each with its Tag total; the selected one (`?tag=`, else the first shown) on the right with its report over the
 * Period and its latest Transactions. A Tag is added from the Add button, in the Add drawer
 * (`?add=tag`, ADR-0046), or typed on a Transaction.
 */
export default async function TagsPage({ searchParams }: TagsPageProps): Promise<ReactElement> {
  const ctx = await getServiceContext();
  const today = swissToday();
  const params = await searchParams;
  const asked = tagsLocationOf(params);
  const [tags, tagTotals, fmt] = await Promise.all([
    listTags(ctx),
    listTagTotals(ctx, today, asked.period),
    getFormatter(),
  ]);
  const totals = new Map(tagTotals.map((tagTotal) => [tagTotal.tagId, tagTotal]));
  const filtered = filterTags(tags, asked.query);
  const visible = asked.sort === 'spend' ? orderBySpend(filtered, totals) : filtered;
  const selected = selectTag(tags, visible, asked.tagId);
  const location = { ...asked, tagId: selected?.id };
  const detail = selected && (await readDetail(ctx, today, asked.period, selected));

  // PROTOTYPE (see ./prototype/model.ts): `?variant=A|B|C` swaps the body, never in production.
  const isPrototyping = process.env.NODE_ENV !== 'production';
  const variant = isPrototyping
    ? VARIANTS.map(({ key }) => key).find(
        (key): key is VariantKey => key !== 'current' && key === params.variant,
      )
    : undefined;
  if (variant) {
    return (
      <PeriodPendingProvider>
        <section className="flex flex-col gap-6">
          <TagsHeader
            tagCount={tags.length}
            location={location}
            today={today}
            control={<ProtoPeriodControl variant={variant} period={asked.period} today={today} />}
          />
          <PeriodPendingRegion>
            <TagsPrototype
              variant={variant}
              tags={await toPrototype(ctx, today, tags, asked)}
              periodLabel={presetLabel(asked.period, today)}
              isAllTime={asked.period === 'all-time'}
            />
          </PeriodPendingRegion>
          <AddTagDrawer />
          <PrototypeSwitcher current={variant} />
        </section>
      </PeriodPendingProvider>
    );
  }

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <TagsHeader tagCount={tags.length} location={location} today={today} />
        <PeriodPendingRegion className="grid items-start gap-6 md:grid-cols-[18rem_1fr] lg:grid-cols-[20rem_1fr]">
          <TagList tags={visible} totals={totals} location={location} fmt={fmt} />
          {detail ? (
            // Keyed by Tag, so opening another one (a merge's target) starts with its menu closed.
            <TagDetail
              key={detail.tag.id}
              {...detail}
              tags={tags}
              location={location}
              isNamed={asked.tagId === detail.tag.id}
              fmt={fmt}
            />
          ) : (
            <NoTag hasTags={tags.length > 0} />
          )}
        </PeriodPendingRegion>
        <AddTagDrawer />
        {isPrototyping && <PrototypeSwitcher current="current" />}
      </section>
    </PeriodPendingProvider>
  );
}

/** What the detail pane shows of the selected Tag: its report over the Period, its dates and latest Transactions. */
async function readDetail(ctx: ServiceContext, today: string, period: PeriodPreset, tag: Tag) {
  const [report, dates, recent] = await Promise.all([
    getTagReport(ctx, today, period, tag.id),
    getTagDates(ctx, tag.id),
    listTransactions(ctx, { tagId: tag.id, pageSize: RECENT_COUNT }),
  ]);
  return {
    tag,
    report,
    periodLabel: presetLabel(period, today),
    dates,
    recent: recent.transactions,
  };
}

/** In the pane's place when no Tag is selected. */
function NoTag({ hasTags }: { hasTags: boolean }) {
  return (
    <p className="text-sm text-muted">
      {hasTags ? 'Pick a Tag.' : 'No Tags yet. Add one, or type a new one on a Transaction.'}
    </p>
  );
}

function AddTagDrawer() {
  return (
    <AddDrawer
      kind="tag"
      title="Add Tag"
      description="A free label cutting across Categories, such as “Vacation 2024”. A Transaction can carry several."
    >
      <CreateTagForm />
    </AddDrawer>
  );
}
