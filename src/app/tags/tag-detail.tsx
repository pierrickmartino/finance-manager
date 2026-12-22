import Link from 'next/link';
import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { ScrollIntoViewOnPhone } from '@/components/scroll-into-view-on-phone';
import {
  BADGE_CLASS,
  CARD_CLASS,
  DETAIL_GRID_CLASS,
  GROUP_LABEL_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { transactionCountLabel } from '@/lib/text';
import type { Tag, TagDates, TagReport } from '@/server/services/tags';
import type { TransactionListItem } from '@/server/services/transactions';
import { tagDrillHref } from './drill-links';
import { LeftOutNotices } from './left-out-notices';
import type { TagsPageLocation } from '@/lib/tags/location';
import { RecentTransactionsCard } from './recent-transactions-card';
import { TagCategories } from './tag-categories';
import { TagMenu } from './tag-menu';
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
  /** Whether the URL names the Tag, so a phone, where the pane sits under the list, shows it. */
  isNamed: boolean;
  fmt: Formatter;
}

/**
 * The detail pane, in two cards side by side on a wide screen: one Tag's header and edits, its Tag
 * total over the Period, its trend and its Categories; then its latest Transactions and a link to all of them
 * (of all time, whatever the Period).
 */
export function TagDetail({
  tag,
  tags,
  report,
  periodLabel,
  dates,
  recent,
  location,
  isNamed,
  fmt,
}: TagDetailProps): ReactElement {
  const { id, name } = tag;
  const transactionsHref = `/transactions?tagId=${id}`;
  return (
    <section aria-label={`Tag ${name}`} className="@container min-w-0 scroll-mt-4">
      <ScrollIntoViewOnPhone isActive={isNamed} />
      <div className={DETAIL_GRID_CLASS}>
        <div className={`${CARD_CLASS} flex min-w-0 flex-col`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule p-4">
            <TagHeading tag={tag} dates={dates} transactionsHref={transactionsHref} fmt={fmt} />
            <TagMenu tag={tag} tags={tags} location={location} />
          </div>
          <Total report={report} periodLabel={periodLabel} location={location} fmt={fmt} />
          <LeftOutNotices tagId={id} leftOut={report.leftOut} />
          <TagTrend tagName={name} trend={report.trend} location={location} />
          <TagCategories tagName={name} report={report} location={location} fmt={fmt} />
        </div>
        <RecentTransactionsCard
          tag={tag}
          recent={recent}
          transactionsHref={transactionsHref}
          fmt={fmt}
        />
      </div>
    </section>
  );
}

interface TagHeadingProps {
  tag: Tag;
  dates: TagDates | null;
  transactionsHref: string;
  fmt: Formatter;
}

/** The Tag's name, its Transactions of all time and the dates they run over, or that it is unused. */
function TagHeading({ tag, dates, transactionsHref, fmt }: TagHeadingProps) {
  const { name, transactionCount } = tag;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <h2 className={`${SECTION_TITLE_CLASS} truncate`}>{name}</h2>
      <Link href={transactionsHref} className="text-sm text-muted hover:underline">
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
      <dt className={GROUP_LABEL_CLASS}>Total · {periodLabel}</dt>
      {totalMinor === null ? (
        <dd className="text-sm text-muted">
          {hasLeftOut ? 'Nothing counted in the Period' : 'No activity in the Period'}
        </dd>
      ) : (
        <>
          <dd className="font-display text-2xl tracking-tight tabular-nums">
            <FigureLink href={tagDrillHref(location, queries.total)}>
              {fmt.amount(totalMinor, { currency: BASE_CURRENCY })}
            </FigureLink>
          </dd>
          <dd className="text-xs text-muted tabular-nums">
            <FigureLink href={tagDrillHref(location, queries.out)}>
              out {fmt.amount(outMinor)}
            </FigureLink>{' '}
            ·{' '}
            <FigureLink href={tagDrillHref(location, queries.in)}>
              in {fmt.amount(inMinor)}
            </FigureLink>{' '}
            · {transactionCountLabel(transactionCount)}
          </dd>
        </>
      )}
    </dl>
  );
}
