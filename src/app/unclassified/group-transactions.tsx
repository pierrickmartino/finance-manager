'use client';

import { TransactionAmount } from '@/components/transaction-amount';
import { GoLink } from '@/components/links';
import Link from 'next/link';
import { Icon } from '@/components/app-shell/icon';
import { BulkActionDock, type BulkEditLists } from '@/components/bulk-edit/bulk-action-dock';
import type { BulkScope } from '@/components/bulk-edit/scope';
import {
  CHECK_CELL_CLASS,
  HeaderCheckbox,
  RowCheckboxCell,
  useRowSelection,
} from '@/components/bulk-edit/row-selection';
import { useFormatter } from '@/components/formatter-provider';
import {
  ICON_BUTTON_CLASS,
  LIST_ITEM_CLASS,
  ROW_LINK_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';
import {
  DATA_CELL_CLASS,
  DATA_DATE_CLASS,
  DATA_HEAD_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS,
  DataTable,
} from '@/components/data-table';
import type { TransactionListItem } from '@/server/services/transactions';
import { rowTotals, totalsLabel } from '../transactions/totals';
import { ruleFromTransactionHref } from '../rules/view';
import { unclassifiedHref } from './view';

interface GroupTransactionsProps {
  groupKey: string;
  /** The group's heading: not repeated per row. */
  description: string;
  /** Members of the group shown (the whole group, up to one page); none once it is emptied. */
  transactions: TransactionListItem[];
  /** Every member of the group still Unclassified, including those not shown. */
  groupCount: number;
  /** What the Bulk edit dock offers. */
  lists: BulkEditLists;
  /** The next group, for "Apply and go to next group"; null for the last one. */
  nextHref: string | null;
}

/**
 * The group's Transactions, ticked for a Bulk edit through the Bulk edit dock, like the
 * Transactions list: one by one, a shift-click range, every row shown from the header, or
 * "Select all N", which scopes the edit to the whole group (its members still Unclassified
 * when it applies, shown or not). Stays mounted once the group is emptied, so the dock can
 * report the last edit.
 */
export function GroupTransactions({
  groupKey,
  description,
  transactions,
  groupCount,
  lists,
  nextHref,
}: GroupTransactionsProps) {
  const fmt = useFormatter();
  const {
    ticked,
    tick,
    tickAll,
    isWholeScope: isWholeGroup,
    setWholeScope,
  } = useRowSelection(transactions.map((t) => t.id));
  // Only listed rows count: classified ones leave the group.
  const selected = transactions.filter((transaction) => ticked.has(transaction.id));

  const hasMore = groupCount > transactions.length;
  const isShownTicked = transactions.length > 0 && selected.length === transactions.length;
  // Every row of a group shown whole is the group: ticked one by one, it is asked about as one.
  const isAll = isWholeGroup || (isShownTicked && !hasMore);

  const scope: BulkScope = isAll
    ? { groupKey }
    : { transactionIds: selected.map((transaction) => transaction.id) };

  return (
    <div className="flex flex-col gap-3">
      <BulkActionDock
        scope={scope}
        count={isAll ? groupCount : selected.length}
        whole="group"
        // Beyond the rows shown neither the sum nor the selection's Tags are known.
        sum={
          hasMore && isAll
            ? ''
            : totalsLabel(rowTotals(selected), (minor, currency) => fmt.amount(minor, { currency }))
        }
        selectedTags={hasMore && isAll ? null : selected.map((transaction) => transaction.tags)}
        widen={
          hasMore && isShownTicked ? { total: groupCount, isAll, onChange: setWholeScope } : null
        }
        onSelectAll={transactions.length > 0 ? () => setWholeScope(true) : undefined}
        nextHref={nextHref}
        groups={lists.groups}
        payeeNames={lists.payeeNames}
        tags={lists.tags}
        onClear={() => tickAll(false)}
      />
      {transactions.length === 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">This group has no Unclassified Transactions left.</p>
          <GoLink href={unclassifiedHref({})} className="self-start">
            Next group
          </GoLink>
        </div>
      ) : (
        <>
          <div>
            <button
              type="button"
              aria-pressed={isAll}
              onClick={() => setWholeScope(true)}
              className={`${SECONDARY_BUTTON_CLASS} ${isAll ? 'bg-accent-tint' : ''}`}
            >
              Select all {groupCount}
            </button>
          </div>
          <DataTable
            label={`Transactions in ${description}`}
            empty="No Transactions."
            isPlain
            head={
              <>
                <th className={CHECK_CELL_CLASS}>
                  <HeaderCheckbox
                    selectedCount={selected.length}
                    rowCount={transactions.length}
                    onChange={tickAll}
                    label="Select every Transaction shown"
                  />
                </th>
                <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
                <th className={DATA_HEAD_CLASS}>Account</th>
                <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Payee</th>
                <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
                <th className={DATA_HEAD_CLASS}>
                  <span className="sr-only">Actions</span>
                </th>
              </>
            }
          >
            {transactions.map((transaction) => {
              const name = transaction.rawDescription || 'Transaction';
              const date = fmt.date(transaction.bookingDate);
              const isTicked = ticked.has(transaction.id);
              return (
                <tr
                  key={transaction.id}
                  className={isTicked ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle}
                >
                  <RowCheckboxCell
                    isTicked={isTicked}
                    onTick={(isChecked, isRange) => tick(transaction.id, isChecked, isRange)}
                    label={`Select ${name} on ${date}`}
                  />
                  <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>{date}</td>
                  <td className={DATA_CELL_CLASS}>
                    <Link
                      href={`/transactions/${transaction.id}`}
                      aria-label={`Open ${name} on ${date}, ${transaction.accountName}`}
                      className={`font-medium ${ROW_LINK_CLASS}`}
                    >
                      {transaction.accountName}
                    </Link>
                    <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                      {date}
                      {transaction.payee && ` · ${transaction.payee.name}`}
                    </div>
                    {/* The heading names the group; only other spellings are worth repeating. */}
                    {transaction.rawDescription !== description && (
                      <div className="text-xs text-muted">
                        {transaction.rawDescription || '(no description)'}
                      </div>
                    )}
                  </td>
                  <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>
                    {transaction.payee?.name ?? <span className="text-muted">—</span>}
                  </td>
                  <td className={`${DATA_NUMBER_CLASS} font-medium`}>
                    <TransactionAmount
                      minor={transaction.amountMinor}
                      currency={transaction.currency}
                      fmt={fmt}
                    />
                  </td>
                  <td className={`${DATA_CELL_CLASS} w-0 whitespace-nowrap`}>
                    <Link
                      href={ruleFromTransactionHref(transaction.id)}
                      aria-label={`Create Rule from ${name} on ${date}`}
                      title="Create Rule"
                      className={ICON_BUTTON_CLASS.quiet}
                    >
                      <Icon name="rules" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        </>
      )}
    </div>
  );
}
