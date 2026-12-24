'use client';

import Link, { useLinkStatus } from 'next/link';
import { useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import type { BulkEditLists } from '@/components/bulk-edit/bulk-action-bar';
import { BulkActionDock } from '@/components/bulk-edit/bulk-action-dock';
import {
  CHECK_CELL_CLASS,
  HeaderCheckbox,
  RowCheckboxCell,
  useRowSelection,
} from '@/components/bulk-edit/row-selection';
import { useFormatter } from '@/components/formatter-provider';
import { CARD_CLASS, KEY_HINT_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import { keyPressOf } from '@/lib/list-step-keys';
import { rowKeyAction } from '@/lib/transactions/row-keys';
import type { BulkFilter } from '@/server/services/transactions/bulk-edit';
import type { CurrencyTotal, TransactionListItem } from '@/server/services/transactions';
import { transactionsHref, type SearchValues } from './search';
import {
  amountClass,
  bankText,
  CategoryLabel,
  rowDescription,
  transactionName,
} from './transaction-display';
import { ROW_LINK_ATTRIBUTE } from './transaction-drawer';
import { partlyMatchingAmount, rowTotals, totalsLabel } from './totals';

const CELL = 'px-3 py-2 align-top';

interface TransactionListProps {
  transactions: TransactionListItem[];
  values: SearchValues;
  page: number;
  /** How many Transactions the filter matches, on every page. */
  total: number;
  /** What every matching Transaction adds up to, per currency: the whole filter's sum. */
  totals: CurrencyTotal[];
  /** The list's filter: the scope of "Select all N matching this filter". */
  filter: BulkFilter;
  /** The Transaction open in the Transaction drawer, if any. */
  openId: string | null;
  /** What the Bulk edit dock offers. */
  lists: BulkEditLists;
  /** Whether rows name their Account: only when the list can hold more than one. */
  isAccountShown: boolean;
  /** Shown under the table (the pagination). */
  children?: ReactNode;
}

/**
 * The page of Transactions. A row's link opens its Transaction in the Transaction drawer over
 * the list (ADR-0024), on every width.
 *
 * Rows can be ticked for a Bulk edit: one by one, a range with shift-click from the last
 * ticked row, or the whole page from the header. The selection lives here only, never in the
 * URL: the page mounts the list afresh (by key) on every page or filter change, which clears it.
 * Once the whole page is ticked, the Bulk edit dock offers "Select all N matching this filter",
 * which widens the selection to the filter itself, every page of it; any other change to the
 * selection narrows it back.
 */
export function TransactionList({
  transactions,
  values,
  page,
  total,
  totals,
  filter,
  openId,
  lists,
  isAccountShown,
  children,
}: TransactionListProps) {
  const selection = useRowSelection(transactions.map((transaction) => transaction.id));
  const { ticked, tick, tickAll, isWholeScope, setWholeScope } = selection;
  // Only listed rows count: an edit can move a ticked row out of the filter.
  const selected = transactions.filter((transaction) => ticked.has(transaction.id));
  const isPageTicked = transactions.length > 0 && selected.length === transactions.length;
  const isAll = isWholeScope && isPageTicked;
  const ids = transactions.map((transaction) => transaction.id);
  // The row whose link takes Tab: the whole table is one Tab stop, the keys walk its rows.
  const [currentId, setCurrentId] = useState<string | null>(null);
  const tabbableId = ids.includes(currentId ?? '') ? currentId : (openId ?? ids[0] ?? null);
  const onRowKeyDown = (event: KeyboardEvent<HTMLTableSectionElement>): void => {
    const id = rowIdOf(event.target);
    const action = rowKeyAction(keyPressOf(event.nativeEvent));
    if (!id || !action) return;
    event.preventDefault();
    if (action === 'tick' || action === 'tickRange') {
      tick(id, action === 'tickRange' || !ticked.has(id), action === 'tickRange');
      return;
    }
    const index = ids.indexOf(id);
    const to = { next: index + 1, previous: index - 1, first: 0, last: ids.length - 1 }[action];
    const nextId = ids[Math.min(Math.max(to, 0), ids.length - 1)];
    if (nextId) focusRowLink(event.currentTarget, nextId);
  };
  const fmt = useFormatter();
  const selectedSum = totalsLabel(isAll ? totals : rowTotals(selected), (minor, currency) =>
    fmt.amount(minor, { currency }),
  );

  return (
    // Bottom room, so the dock never hides the last row or the pagination.
    <div className="flex flex-col gap-3 pb-24">
      <BulkActionDock
        scope={
          isAll ? { filter } : { transactionIds: selected.map((transaction) => transaction.id) }
        }
        count={isAll ? total : selected.length}
        sum={selectedSum}
        // Beyond this page the selection's Tags aren't known.
        selectedTags={isAll ? null : selected.map((transaction) => transaction.tags)}
        widen={
          isPageTicked && total > transactions.length
            ? { total, isAll, onChange: setWholeScope }
            : null
        }
        groups={lists.groups}
        payeeNames={lists.payeeNames}
        tags={lists.tags}
        onClear={() => tickAll(false)}
      />
      <div className={`${CARD_CLASS} relative overflow-x-auto`}>
        <table aria-label="Transactions" className="w-full text-sm">
          <thead className="border-b border-rule text-xs text-muted">
            <tr>
              <th className={CHECK_CELL_CLASS}>
                <HeaderCheckbox
                  selectedCount={selected.length}
                  rowCount={transactions.length}
                  onChange={tickAll}
                  label="Select every Transaction on this page"
                />
              </th>
              {/* On a phone the date moves into each row's meta line, leaving the name room. */}
              <th className={`${CELL} hidden text-left font-medium sm:table-cell`}>Date</th>
              <th className={`${CELL} text-left font-medium`}>Transaction</th>
              <th className={`${CELL} text-right font-medium`}>Amount</th>
            </tr>
          </thead>
          <tbody
            className="divide-y divide-rule"
            onKeyDown={onRowKeyDown}
            onFocus={(event) => setCurrentId(rowIdOf(event.target) ?? currentId)}
          >
            {transactions.map((transaction) => (
              <Row
                key={transaction.id}
                transaction={transaction}
                openHref={transactionsHref(values, page, transaction.id)}
                isOpen={transaction.id === openId}
                isAccountShown={isAccountShown}
                isTicked={ticked.has(transaction.id)}
                isTabbable={transaction.id === tabbableId}
                onTick={(isChecked, isRange) => tick(transaction.id, isChecked, isRange)}
              />
            ))}
          </tbody>
        </table>
      </div>
      <RowKeysHint />
      {children}
    </div>
  );
}

interface RowProps {
  transaction: TransactionListItem;
  /** This list with the Transaction open in the Transaction drawer. */
  openHref: string;
  isOpen: boolean;
  isAccountShown: boolean;
  isTicked: boolean;
  /** Whether its link is the table's one Tab stop. */
  isTabbable: boolean;
  /** `isRange`: shift was held, so the rows from the last ticked one follow. */
  onTick: (isChecked: boolean, isRange: boolean) => void;
}

function Row({
  transaction,
  openHref,
  isOpen,
  isAccountShown,
  isTicked,
  isTabbable,
  onTick,
}: RowProps) {
  const fmt = useFormatter();
  const name = transactionName(transaction);
  // A name made readable keeps the bank's own text a hover away (and in the drawer).
  const original = transaction.payee ? null : bankText(transaction);
  const description = rowDescription(transaction);
  const date = fmt.date(transaction.bookingDate);
  const matchingPart = partlyMatchingAmount(transaction);
  // Rows carry their own solid fill, so a dense list stays crisp.
  const rowClass = isTicked ? 'bg-accent-tint' : isOpen ? 'bg-sunken' : 'bg-surface hover:bg-paper';
  return (
    <tr className={rowClass} data-row-id={transaction.id}>
      <RowCheckboxCell
        isTicked={isTicked}
        onTick={onTick}
        label={`Select ${name} on ${date}`}
        isInTabOrder={false}
      />
      <td className={`${CELL} hidden whitespace-nowrap text-muted tabular-nums sm:table-cell`}>
        {date}
      </td>
      <td className={`${CELL} max-w-0 w-full`}>
        <Link
          href={openHref}
          scroll={false}
          aria-current={isOpen ? 'true' : undefined}
          aria-keyshortcuts="ArrowDown ArrowUp j k x"
          tabIndex={isTabbable ? 0 : -1}
          {...{ [ROW_LINK_ATTRIBUTE]: transaction.id }}
          className={`flex items-center gap-2 font-medium ${ROW_LINK_CLASS}`}
        >
          {/* Two lines on a phone, where one would cut a name to a few letters. */}
          <span
            title={original && original !== name ? original : undefined}
            className="line-clamp-2 break-words sm:block sm:truncate"
          >
            {name}
          </span>
          <OpeningHint />
        </Link>
        <div className="truncate text-xs text-muted">
          <span className="tabular-nums sm:hidden">{date} · </span>
          <CategoryLabel transaction={transaction} />
          {description && <span data-testid="row-description"> · {description}</span>}
          {isAccountShown && ` · ${transaction.accountName}`}
          {transaction.tags.map((tag) => (
            <span key={tag.id} className="ml-1.5">
              #{tag.name}
            </span>
          ))}
        </div>
      </td>
      <td
        className={`${CELL} text-right font-medium whitespace-nowrap tabular-nums ${amountClass(transaction.amountMinor)}`}
      >
        {fmt.amount(transaction.amountMinor, { currency: transaction.currency })}
        {matchingPart !== null && (
          <div className="text-xs font-normal text-muted">
            of which {fmt.amount(matchingPart, { currency: transaction.currency })} matches the
            filter
          </div>
        )}
      </td>
    </tr>
  );
}

/** The id of the row holding `target`, or null outside a row. */
function rowIdOf(target: EventTarget): string | null {
  return target instanceof Element
    ? (target.closest<HTMLElement>('tr[data-row-id]')?.dataset.rowId ?? null)
    : null;
}

/** Moves the focus to a row's link, within the table body `rows`. */
function focusRowLink(rows: HTMLElement, id: string): void {
  rows.querySelector<HTMLElement>(`[${ROW_LINK_ATTRIBUTE}="${CSS.escape(id)}"]`)?.focus();
}

/**
 * The list's keys, under it where a keyboard is likely: never on a touch screen. Hidden from
 * assistive technology, which hears them from each row link's `aria-keyshortcuts`.
 */
function RowKeysHint(): ReactElement {
  const key = (cap: string) => <kbd className={KEY_HINT_CLASS}>{cap}</kbd>;
  return (
    <p
      aria-hidden="true"
      className="hidden flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted md:flex pointer-coarse:hidden"
    >
      {key('↑')}
      {key('↓')} or {key('j')}
      {key('k')} move between rows · {key('x')} selects · {key('↵')} opens
    </p>
  );
}

/** A pulsing dot on a row's link while its Transaction is on its way to the drawer. */
function OpeningHint(): ReactElement | null {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      role="status"
      aria-label="Opening"
      className="size-1.5 shrink-0 rounded-full bg-accent motion-safe:animate-pulse"
    />
  );
}
