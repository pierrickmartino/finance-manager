import { ActionForm } from '@/components/action-form';
import { INPUT_CLASS } from '@/components/named-list';
import Link from 'next/link';
import type { Formatter } from '@/lib/format';
import { transactionCountLabel } from '@/lib/text';
import type {
  Category,
  CategoryGroup,
  CategoryGroupTotal,
  CategoryTotal,
} from '@/server/services/categories';
import type { TransactionListItem } from '@/server/services/transactions';
import { RecentRow } from '@/app/transactions/recent-row';
import {
  createCategoryAction,
  deleteGroupAction,
  shiftGroupAction,
  updateGroupAction,
} from './actions';
import { CategoryRow, ROW_COLUMN_CLASS } from './category-row';
import { EscapeTo } from './escape-to';
import { ScrollIntoViewOnPhone } from '@/components/scroll-into-view-on-phone';
import { periodDays } from './edits';
import { Menu } from '@/components/menu';
import {
  CARD_CLASS,
  DETAIL_GRID_CLASS,
  DANGER_BUTTON_CLASS,
  GHOST_BUTTON_CLASS,
  GROUP_LABEL_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { CategoryIntervalChart } from './category-interval-chart';
import { categoryTransactionsHref, groupTransactionsHref } from './category-links';
import { categoriesHref, type CategoriesPageLocation } from './location';
import { seriesColor } from './stacked-bars';
import { TypeBadge, TypeSelect } from './styles';
import { categoryTotalText } from './view';

interface GroupDetailProps {
  group: CategoryGroup;
  groups: CategoryGroup[];
  categories: Category[];
  /** First / last among the groups of its type: the list shows the groups by type. */
  isFirstOfType: boolean;
  isLastOfType: boolean;
  /** The group's total over the page's Period. */
  groupTotal: CategoryGroupTotal | undefined;
  /** Each Category's total over the Period, by Category id. */
  totals: ReadonlyMap<string, CategoryTotal>;
  /** The Category of the group the pane narrows to, if any. */
  focus: Category | undefined;
  /** The Period's name, which the total line states: "Last 12 months", "Year to date". */
  periodLabel: string;
  /** The latest Transactions of the group, or of the Category in focus, in the Period. */
  recent: TransactionListItem[];
  location: CategoriesPageLocation;
  /** Whether the URL names the group, so a phone, where the pane sits under the list, shows it. */
  isNamed: boolean;
  fmt: Formatter;
}

/**
 * The detail pane, in two cards side by side on a wide screen: one group's header and edits, its
 * total over the Period and its bars by Interval, stacked by Category, its Categories, each
 * narrowing the pane to it, and adding a Category; then its latest Transactions.
 */
export function GroupDetail({
  group,
  groups,
  categories,
  isFirstOfType,
  isLastOfType,
  groupTotal,
  totals,
  focus,
  periodLabel,
  recent,
  location,
  isNamed,
  fmt,
}: GroupDetailProps) {
  const shown = focus ? totals.get(focus.id) : groupTotal;
  const maxTotal = Math.max(
    0,
    ...group.categories.map((category) => Math.abs(totals.get(category.id)?.totalMinor ?? 0)),
  );
  const series = group.categories.flatMap((category, index) => {
    const total = totals.get(category.id);
    return total
      ? [
          {
            id: category.id,
            name: category.name,
            color: seriesColor(index),
            intervals: total.intervals,
          },
        ]
      : [];
  });
  const groupHref = categoriesHref({ period: location.period, groupId: group.id });
  /** The group's, or the Category in focus's, Transactions over some days. */
  const transactionsHref = (days: { from: string; to: string } | undefined) =>
    days &&
    (focus ? categoryTransactionsHref(focus.id, days) : groupTransactionsHref(group.id, days));
  return (
    <section aria-label={`Group ${group.name}`} className="@container min-w-0 scroll-mt-4">
      <ScrollIntoViewOnPhone isActive={isNamed} />
      <div className={DETAIL_GRID_CLASS}>
        <div className={`${CARD_CLASS} flex min-w-0 flex-col`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule p-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className={SECTION_TITLE_CLASS}>{group.name}</h2>
              <TypeBadge type={group.type} />
            </div>
            <div className="flex items-center gap-1">
              <ActionForm
                action={shiftGroupAction.bind(null, group.id, -1)}
                label={`Move ${group.name} up`}
              >
                <button
                  type="submit"
                  aria-label={`Move ${group.name} up`}
                  disabled={isFirstOfType}
                  className={GHOST_BUTTON_CLASS}
                >
                  ↑
                </button>
              </ActionForm>
              <ActionForm
                action={shiftGroupAction.bind(null, group.id, 1)}
                label={`Move ${group.name} down`}
              >
                <button
                  type="submit"
                  aria-label={`Move ${group.name} down`}
                  disabled={isLastOfType}
                  className={GHOST_BUTTON_CLASS}
                >
                  ↓
                </button>
              </ActionForm>
              <Menu trigger="Edit group" triggerClassName={GHOST_BUTTON_CLASS}>
                <ActionForm
                  action={updateGroupAction.bind(null, group.id)}
                  label={`Edit ${group.name}`}
                  className="flex flex-col gap-2"
                  isClosingMenuOnSuccess
                  successMessage="Group saved."
                >
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Group name
                    <input
                      name="name"
                      defaultValue={group.name}
                      required
                      maxLength={100}
                      className={INPUT_CLASS}
                    />
                  </label>
                  <TypeSelect value={group.type} />
                  <button type="submit" className={PRIMARY_BUTTON_CLASS}>
                    Save
                  </button>
                </ActionForm>
                {group.categories.length === 0 && (
                  <div className="border-t border-rule pt-3">
                    <ActionForm
                      action={deleteGroupAction.bind(null, group.id, location.period)}
                      label={`Delete group ${group.name}`}
                      confirmMessage={`Delete the group "${group.name}"?`}
                    >
                      <button type="submit" className={DANGER_BUTTON_CLASS}>
                        Delete group
                      </button>
                    </ActionForm>
                  </div>
                )}
              </Menu>
            </div>
          </div>

          <TotalLine
            totalMinor={shown?.totalMinor ?? null}
            transactionCount={shown?.transactionCount ?? 0}
            periodLabel={periodLabel}
            href={transactionsHref(periodDays(shown?.intervals ?? []))}
            fmt={fmt}
          />
          {focus && (
            <p className="px-4 pt-1 text-xs text-muted">
              Narrowed to <span className="font-medium text-ink">{focus.name}</span> ·{' '}
              <Link
                href={groupHref}
                scroll={false}
                aria-label={`Show all of ${group.name}`}
                aria-keyshortcuts="Escape"
                className="font-medium text-accent-ink hover:underline"
              >
                Show all of {group.name}
              </Link>{' '}
              (Esc)
            </p>
          )}
          {focus && <EscapeTo href={groupHref} />}
          {groupTotal && groupTotal.totalMinor !== null && series.length > 0 && (
            <CategoryIntervalChart
              groupId={group.id}
              groupName={group.name}
              type={group.type}
              series={series}
              focusId={focus?.id}
            />
          )}

          {group.categories.length > 0 && <CategoryHeaderRow />}
          <ul
            aria-label={`Categories of ${group.name}`}
            className="divide-y divide-rule border-t border-rule"
          >
            {group.categories.map((category, index) => (
              <CategoryRow
                key={category.id}
                category={category}
                groups={groups}
                categories={categories}
                total={totals.get(category.id)}
                maxTotal={maxTotal}
                color={seriesColor(index)}
                isFocus={category.id === focus?.id}
                focusHref={
                  category.id === focus?.id
                    ? groupHref
                    : categoriesHref({ ...location, groupId: group.id, categoryId: category.id })
                }
                isFirst={index === 0}
                isLast={index === group.categories.length - 1}
                fmt={fmt}
              />
            ))}
          </ul>
          {group.categories.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-muted">
              No Categories yet. An empty group can be deleted from Edit group.
            </p>
          )}

          <ActionForm
            action={createCategoryAction.bind(null, group.id)}
            label={`New Category in ${group.name}`}
            className="flex gap-2 border-t border-rule p-3"
          >
            <input
              name="name"
              aria-label={`New Category in ${group.name}`}
              placeholder={`Add a Category to ${group.name}…`}
              required
              maxLength={100}
              className={`${INPUT_CLASS} min-w-0 flex-1`}
            />
            <button type="submit" className={PRIMARY_BUTTON_CLASS}>
              Add Category
            </button>
          </ActionForm>
        </div>

        <RecentCard group={group} focus={focus} recent={recent} fmt={fmt} />
      </div>
    </section>
  );
}

interface RecentCardProps {
  group: CategoryGroup;
  focus: Category | undefined;
  recent: TransactionListItem[];
  fmt: Formatter;
}

/**
 * The detail's second card: the latest Transactions of the group, or of the Category in focus, and
 * a link to all of them. A group with no Categories has none to show.
 */
function RecentCard({ group, focus, recent, fmt }: RecentCardProps) {
  if (group.categories.length === 0) return null;
  return (
    <div className={`${CARD_CLASS} flex min-w-0 flex-col`}>
      <h3 className={`px-4 pt-3 ${GROUP_LABEL_CLASS}`}>
        Recent Transactions{focus ? ` of ${focus.name}` : ''}
      </h3>
      {recent.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted">No Transactions in the Period.</p>
      ) : (
        <ul
          aria-label={`Recent Transactions of ${focus ? focus.name : group.name}`}
          className="divide-y divide-rule"
        >
          {recent.map((transaction) => (
            <RecentRow key={transaction.id} transaction={transaction} fmt={fmt} />
          ))}
        </ul>
      )}
      {focus ? (
        focus.transactionCount > 0 && (
          <Link
            href={categoryTransactionsHref(focus.id)}
            className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
          >
            All {transactionCountLabel(focus.transactionCount)} →
          </Link>
        )
      ) : (
        <Link
          href={groupTransactionsHref(group.id)}
          className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
        >
          All Transactions of {group.name} →
        </Link>
      )}
    </div>
  );
}

interface TotalLineProps {
  totalMinor: number | null;
  transactionCount: number;
  periodLabel: string;
  /** Those Transactions, over the Period's days; absent with none. */
  href: string | undefined;
  fmt: Formatter;
}

/**
 * "CHF -1'234.50 · 12 Transactions · Last 12 months", the count a link to those Transactions over
 * the Period, as on the Payees page.
 */
function TotalLine({ totalMinor, transactionCount, periodLabel, href, fmt }: TotalLineProps) {
  const count = transactionCountLabel(transactionCount);
  return (
    <p className="px-4 pt-3 text-sm text-muted">
      <span className="font-medium text-ink tabular-nums">
        {categoryTotalText(totalMinor, fmt)}
      </span>
      {' · '}
      {href && transactionCount > 0 ? (
        <Link href={href} className="hover:text-ink hover:underline">
          {count}
        </Link>
      ) : (
        count
      )}
      {` · ${periodLabel}`}
    </p>
  );
}

/** Names the Category row's columns, which carry no label of their own. */
function CategoryHeaderRow() {
  return (
    <div
      aria-hidden
      className="mt-3 flex items-center gap-4 border-t border-rule px-4 pt-2 pb-1 text-xs text-muted"
    >
      <span className="size-2.5 shrink-0" />
      <span className="flex-1">Category</span>
      <span className={ROW_COLUMN_CLASS.trend}>Trend</span>
      <span className={ROW_COLUMN_CLASS.total}>Total</span>
      <span className={ROW_COLUMN_CLASS.count}>Transactions</span>
      <span className={ROW_COLUMN_CLASS.menu} />
    </div>
  );
}
