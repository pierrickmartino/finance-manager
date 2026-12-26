import { TransactionAmount } from '@/components/transaction-amount';
import Link from 'next/link';
import type { ReactElement } from 'react';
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
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { describeUsedRate } from '@/lib/tax/used-rate';
import type { TaxDrillAmount } from '@/server/services/tax';

interface AmountTableProps {
  amounts: readonly TaxDrillAmount[];
  fmt: Formatter;
}

/**
 * The amounts behind a total of the Tax file, one row each, so that the last column adds up to
 * it: a split Transaction has a row per Split line counted, and only for those. Each row opens
 * its Transaction.
 */
export function AmountTable({ amounts, fmt }: AmountTableProps): ReactElement {
  return (
    <DataTable
      label="Transactions and Split lines"
      empty="No Transactions behind this figure."
      head={
        <>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
          <th className={DATA_HEAD_CLASS}>Transaction</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_NUMBER_HEAD_CLASS}`}>Amount</th>
          <th className={DATA_NUMBER_HEAD_CLASS}>Counted ({BASE_CURRENCY})</th>
        </>
      }
    >
      {amounts.map((amount) => (
        <AmountRow key={amount.lineId ?? amount.transactionId} amount={amount} fmt={fmt} />
      ))}
    </DataTable>
  );
}

function AmountRow({ amount, fmt }: { amount: TaxDrillAmount; fmt: Formatter }) {
  const { transaction, amountMinor, currency, chfMinor } = amount;
  const original = fmt.amount(amountMinor, { currency, hasPlus: true });
  return (
    <tr className={DATA_LINK_ROW_CLASS}>
      <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>{fmt.date(amount.bookingDate)}</td>
      <td className={DATA_NAME_CLASS}>
        <Link href={`/transactions/${transaction.id}`} className={DATA_ROW_LINK_CLASS}>
          <TransactionSummary transaction={transaction} fmt={fmt} hasDate />
          <SplitLineNote amount={amount} />
        </Link>
      </td>
      <td className={`${DATA_WIDE_CLASS} ${DATA_NUMBER_CLASS}`}>
        <TransactionAmount minor={amountMinor} currency={currency} fmt={fmt} />
      </td>
      <td className={`${DATA_NUMBER_CLASS} font-medium`}>
        {chfMinor === null
          ? 'Left out'
          : fmt.amount(chfMinor, { currency: BASE_CURRENCY, hasPlus: true })}
        {currency !== BASE_CURRENCY && (
          <span className="block text-xs font-normal text-muted">
            <span className="sm:hidden">{original} </span>
            {amount.rate ? describeUsedRate(amount.rate, fmt) : 'no FX rate'}
          </span>
        )}
      </td>
    </tr>
  );
}

/** Which Split line of the Transaction is counted: "Split line: Doctor · Glasses". */
function SplitLineNote({ amount }: { amount: TaxDrillAmount }) {
  if (amount.lineId === null) return null;
  const line = amount.transaction.splitLines.find(({ id }) => id === amount.lineId);
  const parts = [line?.category?.name, line?.note].filter(Boolean);
  return (
    <span className="block truncate text-xs font-normal text-muted">
      Split line: {parts.join(' · ')}
    </span>
  );
}
