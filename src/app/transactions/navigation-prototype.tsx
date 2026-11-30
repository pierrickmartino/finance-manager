/**
 * PROTOTYPE, throwaway: three ways to navigate the Transactions list, switchable on the
 * existing `/transactions` route with `?variant=A|B|C` (or the floating bar, or ← →).
 * Only the navigation chrome (filters, periods, paging) changes; the list and the preview
 * are the real ones. Without `?variant=` the page is unchanged; off in production builds.
 *
 *   A Toolbar: a search bar with date presets, active filters as removable chips, the full
 *     filters in a "More filters" popover, numbered pages.
 *   B Period: a month stepper and the year's month strip lead; filters hide in a drawer;
 *     paging reads as Newer / Older in time.
 *   C Views: a sidebar of ready-made views (Needs attention, Kind, Accounts, Group types)
 *     with a compact search on top, and a jump-to-page pager.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  CARD_CLASS,
  GHOST_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  STEP_LINK_CLASS,
  STEP_LINK_DISABLED_CLASS,
} from '@/components/surface';
import { CATEGORY_GROUP_TYPE_LABELS, CATEGORY_GROUP_TYPES } from '@/server/services/categories';
import type { TransactionPage } from '@/server/services/transactions';
import { FilterRail, type FilterLists } from './filter-rail';
import { SEARCH_FIELDS, transactionsHref, type SearchValues } from './search';

export const NAVIGATION_VARIANTS = [
  { key: 'A', name: 'Toolbar & chips' },
  { key: 'B', name: 'Period stepper' },
  { key: 'C', name: 'Views sidebar' },
] as const;

export interface NavigationPrototypeProps {
  variant: string;
  values: SearchValues;
  lists: FilterLists;
  page: TransactionPage | null;
  /** The real list, given the variant's pagination to show under it. */
  renderList: (pagination: ReactNode) => ReactNode;
  /** The real preview pane, or null. */
  preview: ReactNode;
}

export function NavigationPrototype(props: NavigationPrototypeProps) {
  if (props.variant === 'B') return <PeriodVariant {...props} />;
  if (props.variant === 'C') return <ViewsVariant {...props} />;
  return <ToolbarVariant {...props} />;
}

// Shared bits -----------------------------------------------------------------------------------

const INPUT = 'rounded-md border border-rule-strong bg-surface px-3 py-1.5 text-sm';
const PILL = 'rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap';
const PILL_ON = `${PILL} bg-accent-tint text-accent-ink`;
const PILL_OFF = `${PILL} bg-sunken text-ink-soft hover:text-ink`;

function iso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function monthRange(year: number, month: number): { from: string; to: string } {
  return { from: iso(new Date(year, month, 1)), to: iso(new Date(year, month + 1, 0)) };
}

function withValues(values: SearchValues, patch: Partial<SearchValues>): string {
  return transactionsHref({ ...values, ...patch });
}

/** The current non-filter params (only `variant` matters here) kept on every prototype link. */
function keepVariant(href: string, variant: string): string {
  return `${href}${href.includes('?') ? '&' : '?'}variant=${variant}`;
}

/** Hidden inputs for every set filter except `except`, so a small form keeps the rest. */
function HiddenFilters({ values, except }: { values: SearchValues; except: string[] }) {
  return (
    <>
      {SEARCH_FIELDS.filter((field) => values[field] && !except.includes(field)).map((field) => (
        <input key={field} type="hidden" name={field} value={values[field]} />
      ))}
    </>
  );
}

function Count({ page }: { page: TransactionPage | null }) {
  if (!page) return null;
  const first = (page.page - 1) * page.pageSize + 1;
  const last = Math.min(page.total, page.page * page.pageSize);
  return (
    <p className="text-sm text-ink-soft tabular-nums">
      {page.total === 0 ? 'No Transactions match.' : `${first}–${last} of ${page.total}`}
    </p>
  );
}

/** Labels of the set filters, each with the URL that drops it. */
function activeFilters(values: SearchValues, lists: FilterLists): [string, string][] {
  const name = (items: { id: string; name: string }[], id: string) =>
    items.find((item) => item.id === id)?.name ?? id;
  const categories = lists.groups.flatMap((group) => group.categories);
  const labels: Partial<Record<keyof SearchValues, string>> = {
    text: values.text && `“${values.text}”`,
    from: values.from && `From ${values.from}`,
    to: values.to && `To ${values.to}`,
    accountId: values.accountId && name(lists.accounts, values.accountId),
    payeeId: values.payeeId && name(lists.payees, values.payeeId),
    categoryId: values.categoryId && name(categories, values.categoryId),
    tagId: values.tagId && `#${name(lists.tags, values.tagId)}`,
    groupType:
      values.groupType &&
      CATEGORY_GROUP_TYPE_LABELS[values.groupType as keyof typeof CATEGORY_GROUP_TYPE_LABELS],
    status: values.status && (values.status === 'manual' ? 'Manual' : 'Imported'),
    amountMin: values.amountMin && `≥ ${values.amountMin}`,
    amountMax: values.amountMax && `≤ ${values.amountMax}`,
    transfer: values.transfer && (values.transfer === 'only' ? 'Transfers only' : 'No Transfers'),
    unclassified: values.unclassified && 'Unclassified',
    fxRate: values.fxRate && 'No FX rate',
  };
  return Object.entries(labels)
    .filter(([, label]) => label)
    .map(([field, label]) => [label!, withValues(values, { [field]: '' })]);
}

// A: Toolbar & chips ----------------------------------------------------------------------------

function datePresets(): [string, { from: string; to: string }][] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  return [
    ['This month', monthRange(y, m)],
    ['Last month', monthRange(y, m - 1)],
    ['Last 90 days', { from: iso(new Date(y, m, now.getDate() - 89)), to: iso(now) }],
    ['This year', { from: `${y}-01-01`, to: `${y}-12-31` }],
    ['All time', { from: '', to: '' }],
  ];
}

function ToolbarVariant({
  variant,
  values,
  lists,
  page,
  renderList,
  preview,
}: NavigationPrototypeProps) {
  const chips = activeFilters(values, lists);
  return (
    <div className="flex flex-col gap-3">
      <div className={`${CARD_CLASS} flex flex-col gap-3 p-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <form method="get" action="/transactions" className="flex min-w-64 flex-1 gap-2">
            <HiddenFilters values={values} except={['text']} />
            <input type="hidden" name="variant" value={variant} />
            <input
              name="text"
              defaultValue={values.text}
              placeholder="Search description, name, reference…"
              className={`${INPUT} flex-1`}
            />
            <button type="submit" className={PRIMARY_BUTTON_CLASS}>
              Search
            </button>
          </form>
          <details className="relative">
            <summary className={`${SECONDARY_BUTTON_CLASS} cursor-pointer list-none`}>
              More filters ▾
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-72 shadow-2xl">
              <FilterRail values={values} lists={lists} prototypeVariant={variant} />
            </div>
          </details>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {datePresets().map(([label, range]) => {
            const isOn = values.from === range.from && values.to === range.to;
            return (
              <Link
                key={label}
                href={keepVariant(withValues(values, range), variant)}
                className={isOn ? PILL_ON : PILL_OFF}
              >
                {label}
              </Link>
            );
          })}
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-rule pt-3">
            <span className="text-xs text-muted">Filtered by</span>
            {chips.map(([label, href]) => (
              <Link
                key={label}
                href={keepVariant(href, variant)}
                className={`${PILL} flex items-center gap-1.5 bg-accent-tint text-accent-ink hover:bg-sunken`}
                aria-label={`Remove filter ${label}`}
              >
                {label} <span aria-hidden>×</span>
              </Link>
            ))}
            <Link href={keepVariant('/transactions', variant)} className="ml-1 text-xs underline">
              Clear all
            </Link>
          </div>
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <Count page={page} />
          {renderList(page && <NumberedPages values={values} page={page} variant={variant} />)}
        </div>
        {preview}
      </div>
    </div>
  );
}

function pageNumbers(current: number, count: number): (number | '…')[] {
  const wanted = new Set([1, count, current - 1, current, current + 1]);
  const pages = [...wanted].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  return pages.flatMap((n, i) => (i > 0 && n - pages[i - 1]! > 1 ? (['…', n] as const) : [n]));
}

function NumberedPages({
  values,
  page,
  variant,
}: {
  values: SearchValues;
  page: TransactionPage;
  variant: string;
}) {
  if (page.pageCount <= 1) return null;
  const href = (n: number) => keepVariant(transactionsHref(values, n), variant);
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-1 text-sm">
      {page.page > 1 && (
        <Link href={href(page.page - 1)} className={GHOST_BUTTON_CLASS}>
          ‹
        </Link>
      )}
      {pageNumbers(page.page, page.pageCount).map((n, i) =>
        n === '…' ? (
          <span key={`gap-${i}`} className="px-1 text-faint">
            …
          </span>
        ) : (
          <Link
            key={n}
            href={href(n)}
            aria-current={n === page.page ? 'page' : undefined}
            className={`min-w-8 rounded-md px-2 py-1 text-center tabular-nums ${
              n === page.page ? 'bg-accent-tint text-accent-ink' : 'text-ink-soft hover:bg-sunken'
            }`}
          >
            {n}
          </Link>
        ),
      )}
      {page.page < page.pageCount && (
        <Link href={href(page.page + 1)} className={GHOST_BUTTON_CLASS}>
          ›
        </Link>
      )}
    </nav>
  );
}

// B: Period stepper -----------------------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The month the filter covers exactly, if it does. */
function readMonth(values: SearchValues): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})-01$/.exec(values.from);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  return monthRange(year, month).to === values.to ? { year, month } : null;
}

function PeriodVariant({
  variant,
  values,
  lists,
  page,
  renderList,
  preview,
}: NavigationPrototypeProps) {
  const now = new Date();
  const current = readMonth(values);
  const shown = current ?? { year: now.getFullYear(), month: now.getMonth() };
  const monthHref = (year: number, month: number) => {
    const d = new Date(year, month, 1);
    return keepVariant(withValues(values, monthRange(d.getFullYear(), d.getMonth())), variant);
  };
  const isFuture = (year: number, month: number) =>
    year > now.getFullYear() || (year === now.getFullYear() && month > now.getMonth());
  const otherFilters = activeFilters({ ...values, from: '', to: '' }, lists);
  const label = current
    ? new Date(current.year, current.month, 1).toLocaleString('en', {
        month: 'long',
        year: 'numeric',
      })
    : values.from || values.to
      ? `${values.from || '…'} → ${values.to || '…'}`
      : 'All time';

  return (
    <div className="flex flex-col gap-4">
      <div className={`${CARD_CLASS} flex flex-col gap-3 p-4`}>
        <div className="flex items-center justify-between gap-3">
          <Link
            href={monthHref(shown.year, shown.month - 1)}
            className={SECONDARY_BUTTON_CLASS}
            aria-label="Previous month"
          >
            ‹
          </Link>
          <div className="text-center">
            <p className="font-display text-2xl tracking-tight">{label}</p>
            {page && (
              <p className="text-xs text-muted tabular-nums">
                {page.total} Transaction{page.total === 1 ? '' : 's'}
              </p>
            )}
          </div>
          {current && !isFuture(shown.year, shown.month + 1) ? (
            <Link
              href={monthHref(shown.year, shown.month + 1)}
              className={SECONDARY_BUTTON_CLASS}
              aria-label="Next month"
            >
              ›
            </Link>
          ) : (
            <span className={`${SECONDARY_BUTTON_CLASS} opacity-40`}>›</span>
          )}
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          <Link href={monthHref(shown.year - 1, shown.month)} className={PILL_OFF}>
            {shown.year - 1}
          </Link>
          {MONTHS.map((name, month) => {
            const isOn = current?.year === shown.year && current.month === month;
            return isFuture(shown.year, month) ? (
              <span key={name} className={`${PILL} text-faint`}>
                {name}
              </span>
            ) : (
              <Link
                key={name}
                href={monthHref(shown.year, month)}
                className={isOn ? PILL_ON : PILL_OFF}
              >
                {name}
              </Link>
            );
          })}
          <Link
            href={keepVariant(withValues(values, { from: '', to: '' }), variant)}
            className={!values.from && !values.to ? PILL_ON : PILL_OFF}
          >
            All time
          </Link>
        </div>
      </div>

      <details className={`${CARD_CLASS} p-3`}>
        <summary className="flex cursor-pointer flex-wrap items-center gap-1.5 text-sm">
          <span className="font-medium">Filters</span>
          {otherFilters.length === 0 ? (
            <span className="text-muted">none — every Account, Category and Payee</span>
          ) : (
            otherFilters.map(([chip]) => (
              <span key={chip} className={PILL_ON}>
                {chip}
              </span>
            ))
          )}
          <span className="ml-auto text-xs text-muted">Edit ▾</span>
        </summary>
        <div className="mt-3 max-w-md">
          <FilterRail values={values} lists={lists} prototypeVariant={variant} />
        </div>
      </details>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          {page && <TimePager values={values} page={page} variant={variant} />}
          {renderList(page && <TimePager values={values} page={page} variant={variant} />)}
        </div>
        {preview}
      </div>
    </div>
  );
}

/** Paging told in time: page 1 is the newest. */
function TimePager({
  values,
  page,
  variant,
}: {
  values: SearchValues;
  page: TransactionPage;
  variant: string;
}) {
  if (page.pageCount <= 1) return null;
  const href = (n: number) => keepVariant(transactionsHref(values, n), variant);
  return (
    <nav aria-label="Pages" className="flex items-center justify-between text-sm">
      {page.page > 1 ? (
        <Link href={href(page.page - 1)} className={STEP_LINK_CLASS}>
          ‹ Newer
        </Link>
      ) : (
        <span className={STEP_LINK_DISABLED_CLASS}>‹ Newer</span>
      )}
      <span className="text-xs text-muted tabular-nums">
        {page.page} / {page.pageCount}
      </span>
      {page.page < page.pageCount ? (
        <Link href={href(page.page + 1)} className={STEP_LINK_CLASS}>
          Older ›
        </Link>
      ) : (
        <span className={STEP_LINK_DISABLED_CLASS}>Older ›</span>
      )}
    </nav>
  );
}

// C: Views sidebar ------------------------------------------------------------------------------

interface View {
  label: string;
  patch: Partial<SearchValues>;
}

function viewGroups(lists: FilterLists): [string, View[]][] {
  return [
    ['', [{ label: 'All Transactions', patch: {} }]],
    [
      'Needs attention',
      [
        { label: 'Unclassified', patch: { unclassified: 'true' } },
        { label: 'No FX rate yet', patch: { fxRate: 'missing' } },
      ],
    ],
    [
      'Kind',
      [
        { label: 'Transfers', patch: { transfer: 'only' } },
        { label: 'Manual', patch: { status: 'manual' } },
        { label: 'Imported', patch: { status: 'imported' } },
      ],
    ],
    [
      'Group type',
      CATEGORY_GROUP_TYPES.map((type) => ({
        label: CATEGORY_GROUP_TYPE_LABELS[type],
        patch: { groupType: type },
      })),
    ],
    [
      'Accounts',
      lists.accounts
        .filter((account) => !account.archivedAt)
        .map((account) => ({ label: account.name, patch: { accountId: account.id } })),
    ],
  ];
}

function isViewOn(values: SearchValues, patch: Partial<SearchValues>): boolean {
  const set = SEARCH_FIELDS.filter((field) => values[field] && field !== 'text');
  const wanted = Object.keys(patch);
  return (
    set.length === wanted.length &&
    wanted.every(
      (field) => values[field as keyof SearchValues] === patch[field as keyof SearchValues],
    )
  );
}

function ViewsVariant({
  variant,
  values,
  lists,
  page,
  renderList,
  preview,
}: NavigationPrototypeProps) {
  const chips = activeFilters(values, lists);
  const isCustom = !viewGroups(lists).some(([, views]) =>
    views.some((view) => isViewOn(values, view.patch)),
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_20rem]">
      <nav aria-label="Views" className="flex h-fit flex-col gap-4 lg:sticky lg:top-4">
        {viewGroups(lists).map(([title, views]) => (
          <div key={title || 'all'} className="flex flex-col gap-0.5">
            {title && <p className="px-2 pb-1 text-xs font-medium text-muted">{title}</p>}
            {views.map((view) => {
              const isOn = isViewOn(values, view.patch);
              return (
                <Link
                  key={view.label}
                  // A view replaces the filters but keeps the search text.
                  href={keepVariant(
                    transactionsHref({ ...withBlank(), text: values.text, ...view.patch }),
                    variant,
                  )}
                  aria-current={isOn ? 'page' : undefined}
                  className={`truncate rounded-md px-2 py-1.5 text-sm ${
                    isOn
                      ? 'bg-accent-tint font-medium text-accent-ink'
                      : 'text-ink-soft hover:bg-sunken hover:text-ink'
                  }`}
                >
                  {view.label}
                </Link>
              );
            })}
          </div>
        ))}
        {isCustom && (
          <p className="rounded-md bg-accent-tint px-2 py-1.5 text-sm font-medium text-accent-ink">
            Custom filter
          </p>
        )}
      </nav>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <form method="get" action="/transactions" className="flex flex-1 gap-2">
            <HiddenFilters values={values} except={['text']} />
            <input type="hidden" name="variant" value={variant} />
            <input
              name="text"
              defaultValue={values.text}
              placeholder="Search in this view…"
              className={`${INPUT} flex-1`}
            />
          </form>
          <details className="relative">
            <summary className={`${GHOST_BUTTON_CLASS} cursor-pointer list-none`}>
              Advanced ▾
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-72 shadow-2xl">
              <FilterRail values={values} lists={lists} prototypeVariant={variant} />
            </div>
          </details>
        </div>
        {isCustom && chips.length > 0 && (
          <p className="text-xs text-muted">{chips.map(([label]) => label).join(' · ')}</p>
        )}
        <Count page={page} />
        {renderList(page && <JumpPager values={values} page={page} variant={variant} />)}
      </div>
      {preview}
    </div>
  );
}

function withBlank(): SearchValues {
  return Object.fromEntries(SEARCH_FIELDS.map((field) => [field, ''])) as SearchValues;
}

function JumpPager({
  values,
  page,
  variant,
}: {
  values: SearchValues;
  page: TransactionPage;
  variant: string;
}) {
  if (page.pageCount <= 1) return null;
  const href = (n: number) => keepVariant(transactionsHref(values, n), variant);
  const step = (n: number, label: string, isOn: boolean) =>
    isOn ? (
      <Link href={href(n)} className={GHOST_BUTTON_CLASS}>
        {label}
      </Link>
    ) : (
      <span className={`${GHOST_BUTTON_CLASS} opacity-30`}>{label}</span>
    );
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-1 text-sm">
      {step(1, '«', page.page > 1)}
      {step(page.page - 1, '‹', page.page > 1)}
      <form method="get" action="/transactions" className="flex items-center gap-1.5 px-2">
        <HiddenFilters values={values} except={[]} />
        <input type="hidden" name="variant" value={variant} />
        Page
        <input
          name="page"
          type="number"
          min={1}
          max={page.pageCount}
          defaultValue={page.page}
          className={`${INPUT} w-16 py-1 text-center tabular-nums`}
        />
        of {page.pageCount}
      </form>
      {step(page.page + 1, '›', page.page < page.pageCount)}
      {step(page.pageCount, '»', page.page < page.pageCount)}
    </nav>
  );
}
