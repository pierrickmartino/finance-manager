import Link from 'next/link';
import type { Formatter } from '@/lib/format';
import type { Account } from '@/server/services/accounts';
import type { Transaction } from '@/server/services/transactions/model';
import { createManualTransactionAction } from './actions';
import { ManualTransactionForm } from './manual-transaction-form';
import {
  DATA_CELL_CLASS as CELL,
  DATA_HEAD_CLASS as HEAD,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS as WIDE,
  DataTable,
} from '@/components/data-table';
import { SECTION_TITLE_CLASS } from '@/components/surface';

interface ManualTransactionsSectionProps {
  account: Account;
  transactions: Transaction[];
  fmt: Formatter;
  /** Today in Swiss time: the quick-entry form's first date. */
  today: string;
}

/** Quick entry and the list of an Account's Manual transactions (spec 39–40). */
export function ManualTransactionsSection({
  account,
  transactions,
  fmt,
  today,
}: ManualTransactionsSectionProps) {
  const { currency } = account;
  return (
    <section aria-labelledby="manual-transactions" className="flex flex-col gap-3">
      <h2 id="manual-transactions" className={SECTION_TITLE_CLASS}>
        Manual transactions
      </h2>
      {!account.archivedAt && (
        <ManualTransactionForm
          action={createManualTransactionAction.bind(null, account.id)}
          currency={currency}
          submitLabel="Add"
          submitTone="secondary"
          defaultDate={transactions.at(-1)?.bookingDate ?? today}
        />
      )}
      {transactions.length === 0 ? (
        <p className="text-sm text-muted">No Manual transactions yet.</p>
      ) : (
        <DataTable
          label="Manual transactions"
          head={
            <>
              <th className={`${WIDE} ${HEAD}`}>Date</th>
              <th className={HEAD}>Description</th>
              <th className={`${WIDE} ${HEAD}`}>Counterparty</th>
              <th className={`${HEAD} text-right`}>Amount</th>
              <th className={HEAD}>
                <span className="sr-only">Actions</span>
              </th>
            </>
          }
        >
          {transactions.map((transaction) => (
            <tr key={transaction.id}>
              <td className={`${WIDE} ${CELL} whitespace-nowrap text-muted tabular-nums`}>
                {fmt.date(transaction.bookingDate)}
              </td>
              <td className={CELL}>
                {transaction.rawDescription}
                <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                  {fmt.date(transaction.bookingDate)}
                  {transaction.counterpartyName && <> · {transaction.counterpartyName}</>}
                </div>
              </td>
              <td className={`${WIDE} ${CELL}`}>{transaction.counterpartyName}</td>
              <td className={`${CELL} text-right whitespace-nowrap tabular-nums`}>
                {fmt.amount(transaction.amountMinor, { currency })}
              </td>
              <td className={`${CELL} text-right`}>
                {!account.archivedAt && (
                  <Link
                    href={`/accounts/${account.id}/manual/${transaction.id}`}
                    aria-label={`Edit ${transaction.rawDescription} (${fmt.date(transaction.bookingDate)})`}
                    className="underline hover:no-underline"
                  >
                    Edit
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </section>
  );
}
