import { TotalAmount } from '@/components/total-amount';
import Link from 'next/link';
import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import {
  BADGE_CLASS,
  HEADLINE_AMOUNT_CLASS,
  TEXT_LINK_CLASS,
  FIGURE_LABEL_CLASS,
} from '@/components/surface';

import type { Formatter } from '@/lib/format';
import { transactionCountLabel } from '@/lib/text';
import type { Tag, TagDates, TagReport } from '@/server/services/tags';
import type { TransactionListItem } from '@/server/services/transactions';
import { tagDrillHref } from './drill-links';
import { LeftOutNotices } from './left-out-notices';
import type { TagsPageLocation } from '@/lib/tags/location';
import { RecentTransactions } from './recent-transactions';
import { TagCategories } from './tag-categories';
import { TagEdits } from './tag-edits';
import { TagTrend } from './tag-trend';

interface TagDetailProps {
  tag: Tag;
  /** Every Tag, to merge into. */
  tags: Tag[];
  /** Its report over the page's Period: its Tag total, with the money out, the money in and the Categories behind it. */
  report: TagReport;
  /** The Period's name, which the total states: "All time", "Year to date". */
  periodLabel: string;
  /** Its first and last booking dates, of all time; null when unused. */
  dates: TagDates | null;
  /** Its latest Transactions, newest first. */
  recent: TransactionListItem[];
  /** The list's filter and Period, which a merge or delete keeps and a Drill-down returns to. */
  location: TagsPageLocation;
  fmt: Formatter;
}

/**
 * What unfolds under a Tag's lane, in two columns on a wide screen: its Transactions, dates and
 * edits, its Tag total over the Period, its trend and its Categories; then its latest Transactions
 * and a link to all of them (of all time, whatever the Period).
 */
export function TagDetail({
  tag,
  tags,
  report,
  periodLabel,
  dates,
  recent,
  location,
  fmt,
}: TagDetailProps): ReactElement {
  const { id, name } = tag;
  const transactionsHref = `/transactions?tagId=${id}`;
  return (
    <section aria-label={`Tag ${name}`} className="@container border-t border-rule bg-paper">
      <div className="grid @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @4xl:divide-x @4xl:divide-rule">
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
            <TagFacts tag={tag} dates={dates} transactionsHref={transactionsHref} fmt={fmt} />
            {/* At the right even on a line of its own: Merge's panel hangs from its right edge. */}
            <div className="ml-auto">
              <TagEdits tag={tag} tags={tags} location={location} />
            </div>
          </div>
          <Total report={report} periodLabel={periodLabel} location={location} fmt={fmt} />
          <LeftOutNotices tagId={id} leftOut={report.leftOut} />
          <TagTrend tagName={name} trend={report.trend} location={location} />
          <TagCategories tagName={name} report={report} location={location} fmt={fmt} />
        </div>
        <RecentTransactions
          tag={tag}
          recent={recent}
          transactionsHref={transactionsHref}
          fmt={fmt}
        />
      </div>
    </section>
  );
}

interface TagFactsProps {
  tag: Tag;
  dates: TagDates | null;
  transactionsHref: string;
  fmt: Formatter;
}

/** The Tag's Transactions of all time and the dates they run over, or that it is unused. */
function TagFacts({ tag, dates, transactionsHref, fmt }: TagFactsProps) {
  const { transactionCount } = tag;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <Link
        href={transactionsHref}
        className={`touch-target text-sm text-muted ${TEXT_LINK_CLASS}`}
      >
        {transactionCountLabel(transactionCount)}
      </Link>
      {dates && (
        <span className="text-sm text-muted tabular-nums">
          {dates.firstDate === dates.lastDate
            ? fmt.date(dates.firstDate)
            : `${fmt.date(dates.firstDate)} – ${fmt.date(dates.lastDate)}`}
        </span>
      )}
      {transactionCount === 0 && <span className={BADGE_CLASS.warning}>Unused</span>}
    </div>
  );
}

interface TotalProps {
  report: TagReport;
  periodLabel: string;
  location: TagsPageLocation;
  fmt: Formatter;
}

/**
 * The Tag total over the Period, the money out and in under it, each opening its Drill-down; or
 * that there is nothing: no activity, or none of it counted (the notices under it then say what
 * was left out).
 */
function Total({ report, periodLabel, location, fmt }: TotalProps) {
  const { totalMinor, outMinor, inMinor, transactionCount, queries, leftOut } = report;
  const hasLeftOut = leftOut.transferSideCount > 0 || leftOut.unconvertedCount > 0;
  return (
    <dl className="flex flex-col gap-1 p-4">
      <dt className={FIGURE_LABEL_CLASS}>Total · {periodLabel}</dt>
      {totalMinor === null ? (
        <dd className="text-sm text-muted">
          {hasLeftOut ? 'Nothing counted in the Period' : 'No activity in the Period'}
        </dd>
      ) : (
        <>
          <dd className={HEADLINE_AMOUNT_CLASS}>
            <FigureLink href={tagDrillHref(location, queries.total)}>
              <TotalAmount minor={totalMinor} fmt={fmt} />
            </FigureLink>
          </dd>
          <dd className="text-xs text-muted tabular-nums">
            <FigureLink href={tagDrillHref(location, queries.out)}>
              out {fmt.amount(Math.abs(outMinor), { isWhole: true })}
            </FigureLink>{' '}
            ·{' '}
            <FigureLink href={tagDrillHref(location, queries.in)}>
              in {fmt.amount(inMinor, { isWhole: true })}
            </FigureLink>{' '}
            · {transactionCountLabel(transactionCount)}
          </dd>
        </>
      )}
    </dl>
  );
}
