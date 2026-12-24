import Link from 'next/link';
import { accountHref } from '@/lib/accounts/links';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import type { Account } from '@/server/services/accounts';
import type { Transaction } from '@/server/services/transactions/model';
import {
  DATA_CELL_CLASS as CELL,
  DATA_HEAD_CLASS as HEAD,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS as WIDE,
  DataTable,
} from '@/components/data-table';
import { SECTION_TITLE_CLASS, ROW_LINK_CLASS, GO_LINK_CLASS } from '@/components/surface';

/** The newest ones, listed until every one is asked for: the Ledger holds them all. */
const LATEST_COUNT = 10;

interface ManualTransactionsSectionProps {
  account: Account;
  /** Oldest first, as the Ledger. */
  transactions: Transaction[];
  /** Lists every one of them, not only the latest. */
  showsAll: boolean;
  /** The Ledger's Period in the URL, kept by the link to every one. */
  period: PeriodPreset | undefined;
  fmt: Formatter;
}

/**
 * An Account's latest Manual transactions (spec 39–40), newest first, each opening in the
 * Transaction drawer over the Ledger, as its Ledger row does, with its "Edit details". They are
 * added from the Account page's Add button, in the Add drawer.
 */
export function ManualTransactionsSection({
  account,
  transactions,
  showsAll,
  period,
  fmt,
}: ManualTransactionsSectionProps) {
  const { currency } = account;
  const newestFirst = transactions.toReversed();
  const shown = showsAll ? newestFirst : newestFirst.slice(0, LATEST_COUNT);
  return (
    <section aria-labelledby="manual-transactions" className="flex flex-col gap-3">
      <h2 id="manual-transactions" className={SECTION_TITLE_CLASS}>
        Manual transactions
      </h2>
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
            </>
          }
        >
          {shown.map((transaction) => (
            <tr key={transaction.id} className="relative hover:bg-sunken">
              <td className={`${WIDE} ${CELL} whitespace-nowrap text-muted tabular-nums`}>
                {fmt.date(transaction.bookingDate)}
              </td>
              <td className={CELL}>
                {/* The link covers its row, as in the Ledger. All time holds it, whatever its date. */}
                <Link
                  href={accountHref(account.id, { period: 'all-time', selected: transaction.id })}
                  className={`font-medium after:absolute after:inset-0 ${ROW_LINK_CLASS}`}
                >
                  {transaction.rawDescription}
                </Link>
                <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                  {fmt.date(transaction.bookingDate)}
                  {transaction.counterpartyName && <> · {transaction.counterpartyName}</>}
                </div>
              </td>
              <td className={`${WIDE} ${CELL}`}>{transaction.counterpartyName}</td>
              <td className={`${CELL} text-right whitespace-nowrap tabular-nums`}>
                {fmt.amount(transaction.amountMinor, { currency })}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {shown.length < transactions.length && (
        <Link
          href={accountHref(account.id, { tab: 'manage', period, showsAllManual: true })}
          scroll={false}
          className={`self-start ${GO_LINK_CLASS}`}
        >
          Show all {transactions.length} Manual transactions
        </Link>
      )}
    </section>
  );
}
