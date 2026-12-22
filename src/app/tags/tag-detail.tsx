import Link from 'next/link';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { ActionForm } from '@/components/action-form';
import { Menu } from '@/components/menu';
import {
  BADGE_CLASS,
  CARD_CLASS,
  DETAIL_GRID_CLASS,
  GHOST_BUTTON_CLASS,
  GROUP_LABEL_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { transactionCountLabel } from '@/lib/text';
import type { Tag, TagActivity, TagReport } from '@/server/services/tags';
import type { TransactionListItem } from '@/server/services/transactions';
import { RecentRow } from '@/app/transactions/recent-row';
import { deleteTagAction, mergeTagAction, renameTagAction } from './actions';
import { tagDrillHref } from './drill-links';
import { LocationFields } from './form-location';
import { LeftOutNotices } from './left-out-notices';
import type { TagsPageLocation } from './location';
import { TagTrend } from './tag-trend';

interface TagDetailProps {
  tag: Tag;
  /** Every Tag, to merge into. */
  tags: Tag[];
  /** Its report over the page's Period: its Tag total, with the money out and in behind it. */
  report: TagReport;
  /** The Period's name, which the total states: "All time", "Year to date". */
  periodLabel: string;
  /** Its dates and Categories, of all time. */
  activity: TagActivity;
  /** Its latest Transactions, newest first. */
  recent: TransactionListItem[];
  /** The list's filter and Period, which a merge or delete keeps and a Drill-down returns to. */
  location: TagsPageLocation;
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
  activity,
  recent,
  location,
  fmt,
}: TagDetailProps) {
  const { id, name, transactionCount } = tag;
  const { firstDate, lastDate } = activity;
  const transactionsHref = `/transactions?tagId=${id}`;
  return (
    <section aria-label={`Tag ${name}`} className="@container min-w-0">
      <div className={DETAIL_GRID_CLASS}>
        <div className={`${CARD_CLASS} flex min-w-0 flex-col`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule p-4">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <h2 className={`${SECTION_TITLE_CLASS} truncate`}>{name}</h2>
              <Link href={transactionsHref} className="text-sm text-muted hover:underline">
                {transactionCountLabel(transactionCount)}
              </Link>
              {firstDate && lastDate && (
                <span className="text-sm text-muted tabular-nums">
                  {firstDate === lastDate
                    ? fmt.date(firstDate)
                    : `${fmt.date(firstDate)} – ${fmt.date(lastDate)}`}
                </span>
              )}
              {transactionCount === 0 && <span className={BADGE_CLASS.warning}>Unused</span>}
            </div>
            <TagMenu tag={tag} tags={tags} location={location} />
          </div>

          <Total report={report} periodLabel={periodLabel} location={location} fmt={fmt} />
          <LeftOutNotices tagId={id} leftOut={report.leftOut} />
          <TagTrend tagName={name} trend={report.trend} location={location} />

          {activity.topCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-rule px-4 py-3">
              <h3 className={GROUP_LABEL_CLASS}>Mostly</h3>
              <ul aria-label={`Top Categories of ${name}`} className="flex flex-wrap gap-2">
                {activity.topCategories.map((category) => (
                  <li key={category.name} className="rounded-md bg-sunken px-2 py-0.5 text-xs">
                    {category.name} · {category.transactionCount}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className={`${CARD_CLASS} flex min-w-0 flex-col`}>
          <h3 className={`${GROUP_LABEL_CLASS} px-4 pt-3`}>Recent Transactions</h3>
          {recent.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">
              No Transactions carry this Tag yet. Add it from a Transaction or with a Rule.
            </p>
          ) : (
            <ul aria-label={`Recent Transactions of ${name}`} className="divide-y divide-rule">
              {recent.map((transaction) => (
                <RecentRow key={transaction.id} transaction={transaction} fmt={fmt} />
              ))}
            </ul>
          )}
          {transactionCount > recent.length && (
            <Link
              href={transactionsHref}
              className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
            >
              All {transactionCountLabel(transactionCount)} →
            </Link>
          )}
        </div>
      </div>
    </section>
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

interface TagMenuProps {
  tag: Tag;
  tags: Tag[];
  location: TagsPageLocation;
}

/** Rename, merge and delete, behind one menu. */
function TagMenu({ tag, tags, location }: TagMenuProps) {
  const { id, name, transactionCount } = tag;
  const others = tags.filter((other) => other.id !== id);
  return (
    <Menu trigger="Edit Tag" triggerClassName={GHOST_BUTTON_CLASS}>
      <ActionForm action={renameTagAction.bind(null, id)} label={`Rename ${name}`}>
        <Input
          name="name"
          aria-label={`Name of ${name}`}
          defaultValue={name}
          required
          maxLength={100}
          autoComplete="off"
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="ghost">
          Rename
        </Button>
      </ActionForm>
      {others.length > 0 && (
        <ActionForm
          action={mergeTagAction.bind(null, id)}
          label={`Merge ${name}`}
          confirmMessage={`Give every Transaction of "${name}" the chosen Tag instead, and delete "${name}"?`}
        >
          <LocationFields location={location} omit={['tag']} />
          <Select name="targetId" required>
            <SelectTrigger aria-label={`Merge ${name} into`} className="min-w-0 flex-1">
              <SelectValue placeholder="Merge into…" />
            </SelectTrigger>
            <SelectContent>
              {others.map((other) => (
                <SelectItem key={other.id} value={other.id}>
                  {other.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" variant="ghost">
            Merge
          </Button>
        </ActionForm>
      )}
      <div className="border-t border-rule pt-3">
        <ActionForm
          action={deleteTagAction.bind(null, id)}
          label={`Delete ${name}`}
          confirmMessage={
            transactionCount === 0
              ? `Delete "${name}"?`
              : `Delete "${name}"? It is removed from ${transactionCountLabel(transactionCount)}.`
          }
        >
          <LocationFields location={location} omit={['tag']} />
          <Button type="submit" variant="destructive">
            Delete Tag
          </Button>
        </ActionForm>
      </div>
    </Menu>
  );
}
