/*
 * PROTOTYPE — throwaway. Opening a Transaction from the Transactions list without leaving it:
 * a row opens the whole Transaction detail (classify, Split, Transfer, bank fields, History)
 * over or beside the list, instead of today's read-only preview. `?open=1` opens the selected
 * row; `?variant=` picks the container, switchable from the floating bar:
 *   A  Side drawer   — slides over the list from the right, the list dimmed behind it.
 *   B  Split view    — the list narrows to a column and the Transaction fills the rest.
 *   C  Inline expand — the row opens in place, the detail inside the table under it.
 *   D  Bottom sheet  — rises from the bottom over most of the screen, the list above it.
 * `j` / `k` step through the rows of the page, Esc closes. The forms are the real ones.
 */

import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import { ActionForm } from '@/components/action-form';
import { BUTTON_CLASS } from '@/components/named-list';
import type { PrototypeVariant } from '@/components/prototype-switcher';
import {
  CARD_CLASS,
  DANGER_BUTTON_CLASS,
  GHOST_BUTTON_CLASS,
  HEADLINE_AMOUNT_CLASS,
  KEY_HINT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { GuardedLink, UnsavedChangesGuard } from '@/components/unsaved-changes';
import type { Formatter } from '@/lib/format';
import { LIST_STEP_KEYS } from '@/lib/list-step-keys';
import type { CategoryGroup } from '@/server/services/categories';
import type { ServiceContext } from '@/server/services/context';
import { listHistory, type HistoryEntry } from '@/server/services/history';
import type { Payee } from '@/server/services/payees';
import type { Tag } from '@/server/services/tags';
import {
  CLASSIFICATION_FIELD_LABELS,
  getClassification,
  getTransaction,
  type Classification,
  type TransactionDetail,
  type TransactionListItem,
} from '@/server/services/transactions';
import {
  getTransferCounterpart,
  listLinkOptions,
  splitLineSide,
  transactionSide,
  type TransferSideView,
} from '@/server/services/transfers';
import { historyHref } from '../history/history-table';
import { HistoryTimeline } from '../history/history-timeline';
import {
  deleteTransactionFromDetailAction,
  editClassificationAction,
  unlockFieldAction,
} from './[id]/actions';
import { BankDetails } from './[id]/bank-details';
import { ClassificationForm } from './[id]/classification-form';
import { ListStepKeys } from './[id]/list-step-keys';
import { SplitSection, type LineTransfers } from './[id]/split-section';
import { transactionBadges } from './[id]/transaction-badges';
import { TransferSection } from './[id]/transfer-section';
import { EscapeTo, ResetScroll, RevealOpenRow } from './prototype-drawer-client';
import { drawerClosedHref, drawerOpenHref } from './prototype-drawer-href';
import { transactionDetailHref, transactionsHref, type SearchValues } from './search';
import { amountClass, transactionName } from './transaction-display';

export const DRAWER_VARIANTS: readonly PrototypeVariant[] = [
  { key: 'A', name: 'Side drawer' },
  { key: 'B', name: 'Split view' },
  { key: 'C', name: 'Inline expand' },
  { key: 'D', name: 'Bottom sheet' },
];

export function readDrawerVariant(raw: string | string[] | undefined): string {
  const key = typeof raw === 'string' ? raw.toUpperCase() : 'A';
  return DRAWER_VARIANTS.some((variant) => variant.key === key) ? key : 'A';
}

const PANEL_CLASS = `${CARD_CLASS} flex flex-col gap-3 p-5`;
const SCROLL_ID = 'prototype-drawer-scroll';

/* ---------------------------------------------------------------- data */

export interface DrawerData {
  variant: string;
  transaction: TransactionDetail;
  classification: Classification;
  history: HistoryEntry[];
  counterpart: TransferSideView | null;
  linkOptions: TransferSideView[];
  lineTransfers: LineTransfers;
  groups: CategoryGroup[];
  payees: Payee[];
  tags: Tag[];
  fmt: Formatter;
  values: SearchValues;
  closeHref: string;
  previousHref: string | null;
  nextHref: string | null;
  /** 1-based place on this page, and the page's length. */
  position: number;
  pageLength: number;
}

interface LoadDrawerInput {
  ctx: ServiceContext;
  variant: string;
  id: string;
  rows: TransactionListItem[];
  values: SearchValues;
  page: number;
  groups: CategoryGroup[];
  payees: Payee[];
  tags: Tag[];
  fmt: Formatter;
}

async function loadLineTransfers(
  ctx: ServiceContext,
  transaction: TransactionDetail,
): Promise<LineTransfers> {
  const entries = await Promise.all(
    transaction.splitLines.map(async (line) => {
      const side = splitLineSide(line.id);
      const counterpart = line.transferId ? await getTransferCounterpart(ctx, side) : null;
      const options = line.transferId ? [] : await listLinkOptions(ctx, side);
      return [line.id, { counterpart, options }] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/** Everything the Transaction detail shows, for the open row of this page. */
export async function loadDrawer(input: LoadDrawerInput): Promise<DrawerData> {
  const { ctx, id, rows, values, page, variant } = input;
  const transaction = await getTransaction(ctx, id);
  const side = transactionSide(id);
  const [history, classification, counterpart, lineTransfers] = await Promise.all([
    listHistory(ctx, { entityType: 'transaction', entityId: id }),
    getClassification(ctx, id),
    getTransferCounterpart(ctx, side),
    loadLineTransfers(ctx, transaction),
  ]);
  const linkOptions =
    counterpart || transaction.splitLines.length > 0 ? [] : await listLinkOptions(ctx, side);
  const index = rows.findIndex((row) => row.id === id);
  const openHref = (row: TransactionListItem | undefined) =>
    row ? drawerOpenHref(transactionsHref(values, page, row.id), variant) : null;
  return {
    ...input,
    transaction,
    classification,
    history,
    counterpart,
    linkOptions,
    lineTransfers,
    closeHref: drawerClosedHref(transactionsHref(values, page, id), variant),
    previousHref: index > 0 ? openHref(rows[index - 1]) : null,
    nextHref: index >= 0 ? openHref(rows[index + 1]) : null,
    position: index + 1,
    pageLength: rows.length,
  };
}

/* ---------------------------------------------------------------- containers */

interface DrawerLayoutProps {
  variant: string;
  /** The open Transaction, or null with the drawer closed. */
  drawer: DrawerData | null;
  /** The list (toolbar excluded), with the inline detail already inside it for C. */
  list: ReactNode;
  /** Today's preview pane, shown while the drawer is closed. */
  preview: ReactNode;
}

/** The list with the open Transaction in the variant's container. */
export function DrawerLayout({ variant, drawer, list, preview }: DrawerLayoutProps) {
  if (!drawer) {
    return (
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {list}
        {preview}
      </div>
    );
  }
  switch (variant) {
    case 'B':
      return (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          {list}
          <section
            aria-label="Transaction"
            className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]"
          >
            <DrawerChrome drawer={drawer} />
            <div id={SCROLL_ID} className="-m-1 min-h-0 overflow-y-auto p-1 pb-20">
              <DrawerDetail drawer={drawer} isWide />
            </div>
          </section>
        </div>
      );
    case 'C':
      return (
        <div>
          {list}
          <DrawerKeys drawer={drawer} />
        </div>
      );
    case 'D':
      return (
        <div className="pb-[60vh]">
          {list}
          <Link
            href={drawer.closeHref}
            aria-label="Close"
            scroll={false}
            className="fixed inset-x-0 top-0 z-40 h-[40vh] bg-paper/40"
          />
          <section
            role="dialog"
            data-prototype-drawer
            aria-label="Transaction"
            className="fixed inset-x-0 bottom-0 z-40 flex h-[60vh] flex-col rounded-t-3xl border-t border-accent/50 bg-paper shadow-[0_-12px_48px_rgba(0,0,0,0.55)] lg:left-60"
          >
            <span aria-hidden="true" className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-rule" />
            <div className="px-5 pt-2 pb-3">
              <DrawerChrome drawer={drawer} />
            </div>
            <div id={SCROLL_ID} className="min-h-0 flex-1 overflow-y-auto px-5 pb-24">
              <DrawerDetail drawer={drawer} isWide />
            </div>
          </section>
        </div>
      );
    default:
      return (
        <div>
          {list}
          <Link
            href={drawer.closeHref}
            aria-label="Close"
            scroll={false}
            className="fixed inset-0 z-40 bg-paper/60 backdrop-blur-[1px]"
          />
          <section
            role="dialog"
            data-prototype-drawer
            aria-label="Transaction"
            className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[46rem] flex-col border-l border-accent/50 bg-paper shadow-[-12px_0_48px_rgba(0,0,0,0.55)]"
          >
            <div className="border-b border-rule px-5 py-3">
              <DrawerChrome drawer={drawer} />
            </div>
            <div id={SCROLL_ID} className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-24">
              <DrawerDetail drawer={drawer} />
            </div>
          </section>
        </div>
      );
  }
}

/** For C: the detail as it shows inside the table, under its row. */
export function InlineDetail({ drawer }: { drawer: DrawerData }): ReactElement {
  return (
    <div className="flex flex-col gap-4 border-l-2 border-accent bg-paper px-4 py-4">
      <DrawerChrome drawer={drawer} />
      <DrawerDetail drawer={drawer} isWide />
    </div>
  );
}

function DrawerKeys({ drawer }: { drawer: DrawerData }) {
  return (
    <>
      <ListStepKeys previousHref={drawer.previousHref} nextHref={drawer.nextHref} />
      <EscapeTo href={drawer.closeHref} />
      <RevealOpenRow id={drawer.transaction.id} isTop={drawer.variant === 'D'} />
      <ResetScroll targetId={SCROLL_ID} id={drawer.transaction.id} />
    </>
  );
}

/** Close, step and "full page", above the detail in every container. */
function DrawerChrome({ drawer }: { drawer: DrawerData }) {
  const hint = (key: string) => (
    <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
      {key}
    </kbd>
  );
  const step = (href: string | null, label: string, symbol: string, key: string) =>
    href ? (
      <GuardedLink
        href={href}
        scroll={false}
        aria-label={label}
        aria-keyshortcuts={key}
        className={GHOST_BUTTON_CLASS}
      >
        {symbol} {hint(key)}
      </GuardedLink>
    ) : (
      <span aria-disabled="true" className={`${GHOST_BUTTON_CLASS} text-faint`}>
        {symbol} {hint(key)}
      </span>
    );
  return (
    <nav aria-label="Open Transaction" className="flex flex-wrap items-center gap-2 text-sm">
      {drawer.variant !== 'C' && <DrawerKeys drawer={drawer} />}
      <GuardedLink
        href={drawer.closeHref}
        scroll={false}
        className={GHOST_BUTTON_CLASS}
        aria-keyshortcuts="Escape"
      >
        ✕ Close {hint('esc')}
      </GuardedLink>
      <span className="ml-auto flex items-center gap-1">
        {step(drawer.previousHref, 'Previous Transaction', '‹', LIST_STEP_KEYS.previous)}
        <span className="px-1 text-muted tabular-nums">
          {drawer.position} / {drawer.pageLength}
        </span>
        {step(drawer.nextHref, 'Next Transaction', '›', LIST_STEP_KEYS.next)}
      </span>
      <Link
        href={transactionDetailHref(drawer.transaction.id, drawer.values)}
        className="text-sm text-muted hover:underline"
      >
        Full page ↗
      </Link>
    </nav>
  );
}

/* ---------------------------------------------------------------- the detail */

/**
 * The Transaction detail's content for a drawer: a header, then Classification first (the
 * usual reason to open one), its Split, Transfer, bank fields and History. Stacked in one
 * column; `isWide` puts Classification and the bank fields side by side.
 */
export function DrawerDetail({ drawer, isWide = false }: { drawer: DrawerData; isWide?: boolean }) {
  const { transaction, classification, fmt, values } = drawer;
  const counterpartHref = (id: string) => transactionDetailHref(id, values);
  const isSplit = transaction.splitLines.length > 0;
  return (
    <UnsavedChangesGuard>
      <div className="flex flex-col gap-4">
        <DrawerHeader drawer={drawer} />
        <div className={isWide ? 'grid items-start gap-4 xl:grid-cols-2' : 'flex flex-col gap-4'}>
          <section aria-labelledby="drawer-classification" className={PANEL_CLASS}>
            <h2 id="drawer-classification" className={SECTION_TITLE_CLASS}>
              Classification
            </h2>
            <ClassificationForm
              // A new Transaction mounts a fresh form, so a draft never carries over.
              key={transaction.id}
              classification={classification}
              groups={drawer.groups}
              payeeNames={drawer.payees.map((payee) => payee.name)}
              tagNames={drawer.tags.map((tag) => tag.name)}
              action={editClassificationAction.bind(null, transaction.id)}
            />
            <LockedFields classification={classification} />
            <Link
              href={`/rules/new?fromTransaction=${transaction.id}`}
              className="text-sm underline"
            >
              Create rule from this Transaction
            </Link>
          </section>
          <BankDetails transaction={transaction} fmt={fmt} className={PANEL_CLASS} />
        </div>
        <SplitSection
          key={`split-${transaction.id}`}
          transaction={transaction}
          groups={drawer.groups}
          payees={drawer.payees}
          lineTransfers={drawer.lineTransfers}
          fmt={fmt}
          counterpartHref={counterpartHref}
          className={`${PANEL_CLASS} gap-4`}
        />
        {isSplit ? (
          <div className={PANEL_CLASS}>
            <h2 className={SECTION_TITLE_CLASS}>Transfer</h2>
            <p className="text-sm text-muted">Linked line by line, in the Split.</p>
          </div>
        ) : (
          <TransferSection
            transactionId={transaction.id}
            counterpart={drawer.counterpart}
            options={drawer.linkOptions}
            fmt={fmt}
            counterpartHref={counterpartHref}
            className={PANEL_CLASS}
          />
        )}
        <details className={`${CARD_CLASS} flex flex-col gap-3 px-5 py-4`}>
          <summary className="cursor-pointer text-sm font-semibold text-muted">
            History ({drawer.history.length})
          </summary>
          <div className="flex flex-col gap-3 pt-3">
            {drawer.history.length > 0 && (
              <HistoryTimeline entries={drawer.history} fmt={fmt} label="Transaction History" />
            )}
            <Link
              href={historyHref({ entityType: 'transaction', entityId: transaction.id })}
              className="text-sm underline"
            >
              Open in History
            </Link>
          </div>
        </details>
      </div>
    </UnsavedChangesGuard>
  );
}

function DrawerHeader({ drawer }: { drawer: DrawerData }) {
  const { transaction, fmt } = drawer;
  const badges = transactionBadges(transaction, drawer.classification);
  return (
    <header
      aria-label="Transaction"
      className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2"
    >
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <h2 className="text-xl font-semibold break-words">{transactionName(transaction)}</h2>
        <p className="text-sm text-muted">
          {fmt.date(transaction.bookingDate)} ·{' '}
          <Link href={`/accounts/${transaction.accountId}`} className="underline">
            {transaction.accountName}
          </Link>
        </p>
        <ul aria-label="Status" className="flex flex-wrap gap-1.5">
          {badges.map((badge) => (
            <li
              key={badge.label}
              className="rounded-md bg-sunken px-2.5 py-0.5 text-xs font-medium text-ink-soft"
            >
              {badge.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <p
          className={`${HEADLINE_AMOUNT_CLASS} whitespace-nowrap ${amountClass(transaction.amountMinor)}`}
        >
          {fmt.amount(transaction.amountMinor, { currency: transaction.currency })}
        </p>
        <div className="flex items-center gap-3">
          {transaction.isManual && (
            <Link
              href={`/accounts/${transaction.accountId}/manual/${transaction.id}`}
              className={BUTTON_CLASS}
            >
              Edit details
            </Link>
          )}
          <ActionForm
            action={deleteTransactionFromDetailAction.bind(
              null,
              transaction.id,
              transaction.isManual,
              drawer.values,
            )}
            label="Delete Transaction"
            confirmMessage="Delete this Transaction?"
          >
            <button type="submit" className={DANGER_BUTTON_CLASS}>
              Delete
            </button>
          </ActionForm>
        </div>
      </div>
    </header>
  );
}

function LockedFields({ classification }: { classification: Classification }) {
  if (classification.lockedFields.length === 0) return null;
  return (
    <ul aria-label="Locked fields" className="flex flex-wrap items-center gap-2 text-sm">
      <li className="text-ink-soft">Locked against Rules:</li>
      {classification.lockedFields.map((field) => (
        <li key={field} className="flex items-center gap-1.5">
          {CLASSIFICATION_FIELD_LABELS[field]}
          <ActionForm
            action={unlockFieldAction.bind(null, classification.transactionId, field)}
            label={`Unlock ${CLASSIFICATION_FIELD_LABELS[field]}`}
          >
            <button type="submit" className={BUTTON_CLASS}>
              Unlock
            </button>
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}
