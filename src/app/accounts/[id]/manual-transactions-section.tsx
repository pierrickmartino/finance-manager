import { TransactionAmount } from '@/components/transaction-amount';
import { InnerLink } from '@/components/inner-link';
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
  DATA_NUMBER_HEAD_CLASS as NUM_HEAD,
  DATA_DATE_CLASS as DATE,
  DATA_NUMBER_CLASS as NUM,
  DATA_LINK_ROW_CLASS,
  DATA_ROW_LINK_CLASS,
  DataTable,
} from '@/components/data-table';
import { SECTION_TITLE_CLASS, ROW_LINK_IN_GROUP_CLASS, GO_LINK_CLASS } from '@/components/surface';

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
      <DataTable
        label="Manual transactions"
        empty="No Manual transactions yet."
        head={
          <>
            <th className={`${WIDE} ${HEAD}`}>Date</th>
            <th className={HEAD}>Description</th>
            <th className={`${WIDE} ${HEAD}`}>Counterparty</th>
            <th className={NUM_HEAD}>Amount</th>
          </>
        }
      >
        {shown.map((transaction) => (
          <tr key={transaction.id} className={DATA_LINK_ROW_CLASS}>
            <td className={`${WIDE} ${DATE}`}>{fmt.date(transaction.bookingDate)}</td>
            <td className={CELL}>
              {/* The link covers its row, as in the Ledger. All time holds it, whatever its date. */}
              <InnerLink
                href={accountHref(account.id, { period: 'all-time', selected: transaction.id })}
                className={`font-medium ${DATA_ROW_LINK_CLASS} ${ROW_LINK_IN_GROUP_CLASS}`}
              >
                {transaction.rawDescription}
              </InnerLink>
              <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                {fmt.date(transaction.bookingDate)}
                {transaction.counterpartyName && <> · {transaction.counterpartyName}</>}
              </div>
            </td>
            <td className={`${WIDE} ${CELL}`}>{transaction.counterpartyName}</td>
            <td className={NUM}>
              <TransactionAmount minor={transaction.amountMinor} currency={currency} fmt={fmt} />
            </td>
          </tr>
        ))}
      </DataTable>
      {shown.length < transactions.length && (
        <InnerLink
          href={accountHref(account.id, { tab: 'manage', period, showsAllManual: true })}
          scroll={false}
          className={`self-start ${GO_LINK_CLASS}`}
        >
          Show all {transactions.length} Manual transactions
        </InnerLink>
      )}
    </section>
  );
}
