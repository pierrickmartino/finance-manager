import type { Metadata } from 'next';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { presetLabel } from '@/lib/analytics/period';
import { orderBySpend } from '@/lib/spend-order';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { getTagActivity, getTagReport, listTags, listTagTotals } from '@/server/services/tags';
import { listTransactions } from '@/server/services/transactions';
import { CreateTagForm } from './create-tag-form';
import { tagsHref, tagsLocationOf } from './location';
import { TagDetail } from './tag-detail';
import { TagList } from './tag-list';
import { TagsPeriodControl } from './tags-period-control';
import { filterTags, selectTag } from './view';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';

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
export default async function TagsPage({ searchParams }: TagsPageProps) {
  const ctx = await getServiceContext();
  const today = swissToday();
  const asked = tagsLocationOf(await searchParams);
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
  const [report, activity, recent] = selected
    ? await Promise.all([
        getTagReport(ctx, today, asked.period, selected.id),
        getTagActivity(ctx, selected.id),
        listTransactions(ctx, { tagId: selected.id, pageSize: RECENT_COUNT }),
      ])
    : [null, null, null];

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <TitleRow aside={<AddButton choices={[{ kind: 'tag', item: 'Tag' }]} />}>
            <h1 className={PAGE_TITLE_CLASS}>Tags</h1>
          </TitleRow>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-sm text-muted">
              {tags.length} Tag{tags.length === 1 ? '' : 's'}
            </p>
            {/* Keyed by location, so More shows the Period read once a pick arrives. */}
            <TagsPeriodControl key={tagsHref(location)} location={location} today={today} />
          </div>
        </header>
        <PeriodPendingRegion className="grid items-start gap-6 md:grid-cols-[18rem_1fr] lg:grid-cols-[20rem_1fr]">
          <TagList tags={visible} totals={totals} location={location} fmt={fmt} />
          {selected && report && activity && recent ? (
            // Keyed by Tag, so opening another one (a merge's target) starts with its menu closed.
            <TagDetail
              key={selected.id}
              tag={selected}
              tags={tags}
              report={report}
              periodLabel={presetLabel(asked.period, today)}
              activity={activity}
              recent={recent.transactions}
              location={location}
              fmt={fmt}
            />
          ) : (
            <p className="text-sm text-muted">
              {tags.length === 0
                ? 'No Tags yet. Add one, or type a new one on a Transaction.'
                : 'Pick a Tag.'}
            </p>
          )}
        </PeriodPendingRegion>
        <AddDrawer
          kind="tag"
          title="Add Tag"
          description="A free label cutting across Categories, such as “Vacation 2024”. A Transaction can carry several."
        >
          <CreateTagForm />
        </AddDrawer>
      </section>
    </PeriodPendingProvider>
  );
}
