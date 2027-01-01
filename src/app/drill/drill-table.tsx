import { TransactionAmount } from '@/components/transaction-amount';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { TransactionSummary } from '@/app/transactions/transaction-summary';
import {
  DATA_DATE_CLASS,
  DATA_HEAD_CLASS,
  DATA_LINK_ROW_CLASS,
  DATA_NAME_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DATA_ROW_LINK_CLASS,
  DATA_WIDE_CLASS,
  DataTable,
} from '@/components/data-table';
import type { Formatter } from '@/lib/format';
import type { TransactionListItem } from '@/server/services/transactions';

/** A last column that only some Drill-downs show, such as the Card's "Counted (CHF)". */
export interface DrillTableColumn<T> {
  heading: string;
  cell: (transaction: T) => ReactNode;
}

interface DrillTableProps<T extends TransactionListItem> {
  transactions: readonly T[];
  fmt: Formatter;
  extraColumn?: DrillTableColumn<T>;
}

/**
 * The Transactions of a Drill-down (GLOSSARY), named as in the Transactions list, each row opening
 * its Transaction; a split one shows its whole native Amount and "Split (n)" for its Category.
 */
export function DrillTable<T extends TransactionListItem>({
  transactions,
  fmt,
  extraColumn,
}: DrillTableProps<T>) {
  // A phone has room for one amount: the one the figure counted, where there is such a column.
  const amountClass = extraColumn ? DATA_WIDE_CLASS : '';
  return (
    <DataTable
      label="Drill-down Transactions"
      empty="No Transactions behind this figure."
      head={
        <>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
          <th className={DATA_HEAD_CLASS}>Transaction</th>
          <th className={`${amountClass} ${DATA_NUMBER_HEAD_CLASS}`}>Amount</th>
          {extraColumn && <th className={DATA_NUMBER_HEAD_CLASS}>{extraColumn.heading}</th>}
        </>
      }
    >
      {transactions.map((transaction) => (
        <tr key={transaction.id} className={DATA_LINK_ROW_CLASS}>
          <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>
            {fmt.date(transaction.bookingDate)}
          </td>
          <td className={DATA_NAME_CLASS}>
            <Link href={`/transactions/${transaction.id}`} className={DATA_ROW_LINK_CLASS}>
              <TransactionSummary transaction={transaction} fmt={fmt} hasDate />
            </Link>
          </td>
          <td className={`${amountClass} ${DATA_NUMBER_CLASS} font-medium`}>
            <TransactionAmount
              minor={transaction.amountMinor}
              currency={transaction.currency}
              fmt={fmt}
            />
          </td>
          {extraColumn && <td className={DATA_NUMBER_CLASS}>{extraColumn.cell(transaction)}</td>}
        </tr>
      ))}
    </DataTable>
  );
}
