import { loadDataStart } from '@/server/services/analytics/data-start';
import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { presetDates, presetLabel, type PeriodPreset } from '@/lib/analytics/period';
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
  type TagTotal,
} from '@/server/services/tags';
import { listTransactions } from '@/server/services/transactions';
import { CreateTagForm } from './create-tag-form';
import { tagsLocationOf, type TagOrder } from '@/lib/tags/location';
import { TagDetail } from './tag-detail';
import { TagTimeline } from './tag-timeline';
import { TagsHeader } from './tags-header';
import { TagsToolbar } from './tags-toolbar';
import { layoutTimeline, orderByLatest } from './timeline';
import { selectTag, shownTags } from './view';
import { AddDrawer } from '@/components/add-drawer';

export const metadata: Metadata = { title: 'Tags · Finance Manager' };

/** How many of the open Tag's Transactions its detail lists. */
const RECENT_COUNT = 10;

interface TagsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The Tags (spec 58-59) on a timeline (ADR-0053), read over the page's own Period (`?period=`, All
 * time by default): a lane each, the last booked first (or `?sort=spend`, `?sort=name`), filtered
 * by `?q=`, with its Tag total. The one the URL names (`?tag=`) is open, its report over the Period
 * and its latest Transactions unfolded under its lane. A Tag is added from the Add button, in the
 * Add drawer (`?add=tag`, ADR-0046), or typed on a Transaction.
 */
export default async function TagsPage({ searchParams }: TagsPageProps): Promise<ReactElement> {
  const ctx = await getServiceContext();
  const today = swissToday();
  const asked = tagsLocationOf(await searchParams);
  const [tags, tagTotals, dataStart, fmt] = await Promise.all([
    listTags(ctx),
    listTagTotals(ctx, today, asked.period),
    loadDataStart(ctx),
    getFormatter(),
  ]);
  const totals = new Map(tagTotals.map((tagTotal) => [tagTotal.tagId, tagTotal]));
  const selected = selectTag(tags, asked.tagId);
  const location = { ...asked, tagId: selected?.id };
  const lanes = inOrder(shownTags(tags, asked.query, selected?.id), totals, asked.sort);
  const detail = selected && (await readDetail(ctx, today, asked.period, selected));

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <TagsHeader
          tagCount={tags.length}
          location={location}
          today={today}
          dates={presetDates(today, dataStart.firstTransaction, fmt.date)}
        />
        <PeriodPendingRegion className="flex flex-col gap-3">
          <TagsToolbar location={location} />
          {lanes.length > 0 ? (
            <>
              <TagTimeline
                timeline={layoutTimeline(lanes, totals)}
                location={location}
                periodLabel={presetLabel(asked.period, today)}
                detail={
                  detail && (
                    // Keyed by Tag, so opening another one (a merge's target) starts with its menu closed.
                    <TagDetail
                      key={detail.tag.id}
                      {...detail}
                      tags={tags}
                      location={location}
                      fmt={fmt}
                    />
                  )
                }
              />
              <p className="text-xs text-muted">
                Net by month, each Tag on its own scale: money out above the line, money in below.
              </p>
            </>
          ) : (
            <NoTag query={asked.query} hasTags={tags.length > 0} />
          )}
        </PeriodPendingRegion>
        <AddTagDrawer />
      </section>
    </PeriodPendingProvider>
  );
}

/** The Tags, which come A-Z, in the order asked for. */
function inOrder(tags: Tag[], totals: ReadonlyMap<string, TagTotal>, order: TagOrder): Tag[] {
  if (order === 'spend') return orderBySpend(tags, totals);
  return order === 'latest' ? orderByLatest(tags, totals) : tags;
}

/** What unfolds of the open Tag: its report over the Period, its dates and latest Transactions. */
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

/** In the timeline's place when it has no lane. */
function NoTag({ query, hasTags }: { query: string; hasTags: boolean }) {
  return (
    <p className="text-sm text-muted">
      {hasTags
        ? `No Tag matches "${query}".`
        : 'No Tags yet. Add one, or type a new one on a Transaction.'}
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
