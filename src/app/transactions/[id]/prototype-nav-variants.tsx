/*
 * PROTOTYPE — throwaway. Four ways to navigate into, through and out of a Transaction on
 * `/transactions/[id]`, switchable with `?variant=A|B|C|D` and the floating bar:
 *   A  Current     — today's top line: "← Transactions" and "‹ Previous · 12 of 48 · Next ›".
 *   B  Breadcrumb  — where you are in words (the list's filters), a progress meter, and the
 *                    neighbours named as peek cards.
 *   C  Rail        — master/detail: the list's page stays beside the Transaction as a rail.
 *   D  Dock        — no top line: a floating dock carries close, step and position; Esc closes.
 * Only the navigation swaps; the rest of the page is the real one. Read-only, no new mutations.
 */

import type { ReactElement, ReactNode } from 'react';
import { PrototypeSwitcher, type PrototypeVariant } from '@/components/prototype-switcher';
import {
  CARD_CLASS,
  DOCK_BUTTON_CLASS,
  DOCK_CLASS,
  FILTER_CHIP_CLASS,
  KEY_HINT_CLASS,
} from '@/components/surface';
import { GuardedLink } from '@/components/unsaved-changes';
import type { Formatter } from '@/lib/format';
import { LIST_STEP_KEYS } from '@/lib/list-step-keys';
import { listAccounts } from '@/server/services/accounts';
import type { ServiceContext } from '@/server/services/context';
import {
  listTransactions,
  listTransactionsByIds,
  type TransactionListItem,
  type TransactionPlace,
} from '@/server/services/transactions';
import type { CategoryGroup } from '@/server/services/categories';
import type { Payee } from '@/server/services/payees';
import type { Tag } from '@/server/services/tags';
import { BackToTransactions } from '../back-to-list';
import { transactionDetailHref, type SearchValues, type TransactionSearch } from '../search';
import { filterChips } from '../toolbar';
import { amountClass, categoryText, transactionName } from '../transaction-display';
import { DETAIL_TOP_LINE_CLASS } from './detail-layout';
import { ListStepKeys } from './list-step-keys';
import { ListStepper } from './list-stepper';
import { EscapeTo, RevealCurrentRow } from './prototype-nav-client';

export const NAV_VARIANTS: readonly PrototypeVariant[] = [
  { key: 'A', name: 'Current' },
  { key: 'B', name: 'Breadcrumb + peeks' },
  { key: 'C', name: 'List rail' },
  { key: 'D', name: 'Floating dock' },
];

export function readNavVariant(raw: string | string[] | undefined): string {
  const key = typeof raw === 'string' ? raw.toUpperCase() : 'A';
  return NAV_VARIANTS.some((variant) => variant.key === key) ? key : 'A';
}

/** `href` with `?variant=` kept, so stepping stays on the variant under review. */
function withVariant(href: string, variant: string): string {
  const [path, query = ''] = href.split('?');
  const params = new URLSearchParams(query);
  params.set('variant', variant);
  return `${path}?${params.toString()}`;
}

export interface NavData {
  variant: string;
  transactionId: string;
  listFilters: SearchValues | null;
  place: TransactionPlace | null;
  backHref: string;
  /** The list's filters in words; empty for the unfiltered list. */
  chips: string[];
  previous: TransactionListItem | null;
  next: TransactionListItem | null;
  /** The list page the Transaction sits on (variant C only). */
  rail: TransactionListItem[] | null;
  fmt: Formatter;
}

interface LoadNavInput {
  ctx: ServiceContext;
  variant: string;
  transactionId: string;
  listSearch: TransactionSearch | null;
  place: TransactionPlace | null;
  backHref: string;
  lists: { groups: CategoryGroup[]; payees: Payee[]; tags: Tag[] };
  fmt: Formatter;
}

/** What the variants need beyond today's page: the neighbours, the filters in words, a page. */
export async function loadNavData(input: LoadNavInput): Promise<NavData> {
  const { ctx, variant, listSearch, place, fmt } = input;
  const listFilters = listSearch?.values ?? null;
  const neighbourIds = [place?.previousId, place?.nextId].filter((id): id is string => !!id);
  const [neighbours, accounts, page] = await Promise.all([
    listTransactionsByIds(ctx, neighbourIds),
    listFilters ? listAccounts(ctx) : Promise.resolve([]),
    variant === 'C' && listSearch?.query && place
      ? listTransactions(ctx, { ...listSearch.query, page: place.page })
      : Promise.resolve(null),
  ]);
  const byId = new Map(neighbours.map((row) => [row.id, row]));
  const chips = listFilters
    ? filterChips(listFilters, { accounts, ...input.lists }, (iso) => fmt.date(iso)).map(
        (chip) => chip.label,
      )
    : [];
  return {
    variant,
    transactionId: input.transactionId,
    listFilters,
    place,
    backHref: input.backHref,
    chips,
    previous: place?.previousId ? (byId.get(place.previousId) ?? null) : null,
    next: place?.nextId ? (byId.get(place.nextId) ?? null) : null,
    rail: page?.transactions ?? null,
    fmt,
  };
}

function stepHref(nav: NavData, row: TransactionListItem | null): string | null {
  return row ? withVariant(transactionDetailHref(row.id, nav.listFilters), nav.variant) : null;
}

function Keys({ nav }: { nav: NavData }): ReactElement {
  return (
    <ListStepKeys previousHref={stepHref(nav, nav.previous)} nextHref={stepHref(nav, nav.next)} />
  );
}

/** Wraps the page body in the variant's navigation. */
export function TransactionNav({ nav, children }: { nav: NavData; children: ReactNode }) {
  const body = (() => {
    switch (nav.variant) {
      case 'B':
        return <BreadcrumbVariant nav={nav}>{children}</BreadcrumbVariant>;
      case 'C':
        return <RailVariant nav={nav}>{children}</RailVariant>;
      case 'D':
        return <DockVariant nav={nav}>{children}</DockVariant>;
      default:
        return <CurrentVariant nav={nav}>{children}</CurrentVariant>;
    }
  })();
  return (
    <>
      {body}
      <PrototypeSwitcher
        variants={NAV_VARIANTS}
        current={nav.variant}
        storageKey="prototype:transaction-nav"
      />
    </>
  );
}

/* ---------------------------------------------------------------- A: Current */

function CurrentVariant({ nav, children }: { nav: NavData; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <div className={DETAIL_TOP_LINE_CLASS}>
        <BackToTransactions href={nav.backHref} />
        {nav.listFilters && nav.place && (
          <ListStepper place={nav.place} listFilters={nav.listFilters} />
        )}
      </div>
      {children}
    </section>
  );
}

/* ---------------------------------------------------------------- B: Breadcrumb + peeks */

function BreadcrumbVariant({ nav, children }: { nav: NavData; children: ReactNode }) {
  const { place } = nav;
  const fraction = place?.position ? place.position / Math.max(place.total, 1) : null;
  return (
    <section className="flex flex-col gap-5">
      <Keys nav={nav} />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-col gap-2">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <li>
              <GuardedLink
                href={nav.backHref}
                className="font-medium text-ink-soft hover:underline"
              >
                Transactions
              </GuardedLink>
            </li>
            <li aria-hidden="true" className="text-faint">
              /
            </li>
            <li className="flex flex-wrap gap-1.5">
              {nav.chips.length === 0 ? (
                <span className="text-muted">{nav.listFilters ? 'All' : 'Opened directly'}</span>
              ) : (
                nav.chips.map((chip) => (
                  <span key={chip} className={FILTER_CHIP_CLASS}>
                    {chip}
                  </span>
                ))
              )}
            </li>
            {place && (
              <>
                <li aria-hidden="true" className="text-faint">
                  /
                </li>
                <li className="text-muted tabular-nums" aria-current="page">
                  {place.position ?? '—'} of {place.total}
                  {!place.matches && ' · no longer matches'}
                </li>
              </>
            )}
          </ol>
          {fraction !== null && (
            <div
              role="meter"
              aria-label="Position in the list"
              aria-valuenow={place?.position ?? 0}
              aria-valuemin={1}
              aria-valuemax={place?.total ?? 1}
              className="h-1 w-full max-w-md overflow-hidden rounded-full bg-sunken"
            >
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${fraction * 100}%` }}
              />
            </div>
          )}
        </nav>
        {place && (
          <div className="grid grid-cols-2 gap-3 lg:w-[30rem]">
            <Peek nav={nav} row={nav.previous} direction="previous" />
            <Peek nav={nav} row={nav.next} direction="next" />
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

function Peek({
  nav,
  row,
  direction,
}: {
  nav: NavData;
  row: TransactionListItem | null;
  direction: 'previous' | 'next';
}) {
  const isNext = direction === 'next';
  const label = isNext ? 'Older' : 'Newer';
  const key = LIST_STEP_KEYS[direction];
  const href = stepHref(nav, row);
  const base = `${CARD_CLASS} flex min-w-0 flex-col gap-0.5 px-3 py-2 text-sm ${isNext ? 'items-end text-right' : ''}`;
  if (!row || !href) {
    return (
      <span aria-disabled="true" className={`${base} text-faint`}>
        <span className="text-xs">{isNext ? 'End of list' : 'Start of list'}</span>
      </span>
    );
  }
  return (
    <GuardedLink
      href={href}
      aria-label={`${label} Transaction: ${transactionName(row)}`}
      aria-keyshortcuts={key}
      className={`${base} hover:border-accent/60`}
    >
      <span className="flex items-center gap-1.5 text-xs text-muted">
        {!isNext && '‹ '}
        {label}
        <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
          {key}
        </kbd>
        {isNext && ' ›'}
      </span>
      <span className="w-full truncate font-medium">{transactionName(row)}</span>
      <span className={`text-xs tabular-nums ${amountClass(row.amountMinor) || 'text-ink-soft'}`}>
        {nav.fmt.amount(row.amountMinor, { currency: row.currency })} ·{' '}
        {nav.fmt.date(row.bookingDate)}
      </span>
    </GuardedLink>
  );
}

/* ---------------------------------------------------------------- C: List rail */

const RAIL_ID = 'prototype-transaction-rail';

function RailVariant({ nav, children }: { nav: NavData; children: ReactNode }) {
  const { place, rail } = nav;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
      <Keys nav={nav} />
      <aside
        aria-label="Transactions list"
        className={`${CARD_CLASS} flex flex-col overflow-hidden xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)]`}
      >
        <div className="flex flex-col gap-1.5 border-b border-rule px-4 py-3">
          <GuardedLink href={nav.backHref} className="text-sm font-medium hover:underline">
            ← Transactions
          </GuardedLink>
          <p className="text-xs text-muted">
            {nav.chips.length > 0
              ? nav.chips.join(' · ')
              : nav.listFilters
                ? 'All'
                : 'Opened directly'}
            {place && (
              <>
                {' · '}
                <span className="tabular-nums">
                  {place.position ?? '—'} of {place.total}
                </span>
              </>
            )}
          </p>
        </div>
        {rail ? (
          <ol id={RAIL_ID} className="relative min-h-0 flex-1 overflow-y-auto py-1">
            {!place?.matches && (
              <li className="px-4 py-2 text-xs text-warning">
                This one no longer matches the list.
              </li>
            )}
            {rail.map((row) => (
              <RailRow key={row.id} nav={nav} row={row} isCurrent={row.id === nav.transactionId} />
            ))}
          </ol>
        ) : (
          <p className="px-4 py-3 text-sm text-muted">
            Open it from the list to see its neighbours.
          </p>
        )}
        {place && (
          <p className="border-t border-rule px-4 py-2 text-xs text-muted">
            Page {place.page} of {Math.max(1, Math.ceil(place.total / place.pageSize))} ·{' '}
            <kbd className={KEY_HINT_CLASS}>k</kbd> <kbd className={KEY_HINT_CLASS}>j</kbd> step
          </p>
        )}
        <RevealCurrentRow railId={RAIL_ID} />
      </aside>
      {/* The page body, without its own top line. */}
      <section className="flex min-w-0 flex-col gap-5">{children}</section>
    </div>
  );
}

function RailRow({
  nav,
  row,
  isCurrent,
}: {
  nav: NavData;
  row: TransactionListItem;
  isCurrent: boolean;
}) {
  return (
    <li>
      <GuardedLink
        href={stepHref(nav, row) ?? '#'}
        aria-current={isCurrent ? 'page' : undefined}
        className={`flex flex-col gap-0.5 border-l-2 px-4 py-2 text-sm ${
          isCurrent ? 'border-accent bg-accent-tint' : 'border-transparent hover:bg-ink/5'
        }`}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{transactionName(row)}</span>
          <span className={`shrink-0 tabular-nums ${amountClass(row.amountMinor)}`}>
            {nav.fmt.amount(row.amountMinor, { currency: row.currency })}
          </span>
        </span>
        <span className="flex justify-between gap-2 text-xs text-muted">
          <span>{nav.fmt.date(row.bookingDate)}</span>
          <span className="truncate">{categoryText(row)}</span>
        </span>
      </GuardedLink>
    </li>
  );
}

/* ---------------------------------------------------------------- D: Floating dock */

function DockVariant({ nav, children }: { nav: NavData; children: ReactNode }) {
  const { place } = nav;
  const previousHref = stepHref(nav, nav.previous);
  const nextHref = stepHref(nav, nav.next);
  return (
    <section className="flex flex-col gap-5 pb-28">
      <Keys nav={nav} />
      <EscapeTo href={nav.backHref} />
      {children}
      <nav
        aria-label="Transactions list"
        className={`${DOCK_CLASS} fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 lg:left-[calc(50%+8rem)]`}
      >
        <GuardedLink href={nav.backHref} className={DOCK_BUTTON_CLASS} aria-keyshortcuts="Escape">
          ✕ <span className="hidden sm:inline">Transactions</span>
          <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
            esc
          </kbd>
        </GuardedLink>
        {place && (
          <>
            <span aria-hidden="true" className="mx-1 h-6 w-px bg-rule" />
            <DockStep
              href={previousHref}
              label="Newer"
              shortcut={LIST_STEP_KEYS.previous}
              row={nav.previous}
            >
              ‹
            </DockStep>
            <span role="status" className="flex flex-col items-center px-2 leading-tight">
              <span className="tabular-nums">
                {place.position ?? '—'} / {place.total}
              </span>
              <span className="max-w-40 truncate text-xs text-muted">
                {place.matches ? (nav.chips[0] ?? 'All') : 'No longer matches'}
              </span>
            </span>
            <DockStep href={nextHref} label="Older" shortcut={LIST_STEP_KEYS.next} row={nav.next}>
              ›
            </DockStep>
          </>
        )}
      </nav>
    </section>
  );
}

function DockStep({
  href,
  label,
  shortcut,
  row,
  children,
}: {
  href: string | null;
  label: string;
  shortcut: string;
  row: TransactionListItem | null;
  children: ReactNode;
}) {
  const hint = (
    <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
      {shortcut}
    </kbd>
  );
  if (!href || !row) {
    return (
      <button type="button" disabled className={DOCK_BUTTON_CLASS}>
        {children}
        {hint}
      </button>
    );
  }
  return (
    <GuardedLink
      href={href}
      aria-label={`${label} Transaction: ${transactionName(row)}`}
      aria-keyshortcuts={shortcut}
      title={`${label}: ${transactionName(row)}`}
      className={DOCK_BUTTON_CLASS}
    >
      {children}
      {hint}
    </GuardedLink>
  );
}
