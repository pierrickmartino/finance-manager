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
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { NO_HOLDER_ID, taxDrillHref } from '@/lib/tax/links';
import type { Contributions, HolderContributions, NotCountedAmount } from '@/server/services/tax';
import { AccountRow } from './category-breakdown';
import { TotalLink } from './total-link';

interface ContributionsSectionProps {
  contributions: Contributions;
  year: number;
  fmt: Formatter;
}

/** Each Holder's 3a contributions by 3a Account, then the other money that came into a 3a. */
export function ContributionsSection({
  contributions: { byHolder, notCounted },
  year,
  fmt,
}: ContributionsSectionProps): ReactElement {
  return (
    <section aria-labelledby="contributions" className="flex flex-col gap-3">
      <h2 id="contributions" className={SECTION_TITLE_CLASS}>
        3a contributions
      </h2>
      {byHolder.length === 0 ? (
        <p className="text-sm text-muted">No 3a Account in this Tax year.</p>
      ) : (
        <ul
          aria-label="3a contributions by Holder"
          className={`${CARD_CLASS} divide-y divide-rule`}
        >
          {byHolder.map((held) => (
            <HolderRow key={held.holder?.id ?? NO_HOLDER_ID} held={held} year={year} fmt={fmt} />
          ))}
        </ul>
      )}
      {notCounted.length > 0 && <NotCounted amounts={notCounted} fmt={fmt} />}
    </section>
  );
}

/** A Holder's name and total, over a line per 3a Account. */
function HolderRow({
  held,
  year,
  fmt,
}: {
  held: HolderContributions;
  year: number;
  fmt: Formatter;
}) {
  const { holder, unconvertedCount, accounts } = held;
  const name = holder?.name ?? 'No Holder';
  const hrefOf = (accountId?: string) =>
    taxDrillHref({ year, section: 'contribution', id: holder?.id ?? NO_HOLDER_ID, accountId });
  return (
    <li className="flex flex-col gap-1 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-medium">
        <h3 className="min-w-0 break-words">{name}</h3>
        <TotalLink total={held} name={name} href={hrefOf()} fmt={fmt} />
      </div>
      {unconvertedCount > 0 && (
        <p className="text-sm text-warning">{leftOutForFx(unconvertedCount, 'amount')}</p>
      )}
      <ul aria-label={`3a Accounts, ${name}`} className="text-sm">
        {accounts.map((account) => (
          <AccountRow key={account.id} account={account} href={hrefOf(account.id)} fmt={fmt} />
        ))}
      </ul>
    </li>
  );
}

/** Other money into a 3a, each row opening its Transaction, where a Transfer can be linked. */
function NotCounted({ amounts, fmt }: { amounts: readonly NotCountedAmount[]; fmt: Formatter }) {
  return (
    <section aria-labelledby="not-counted" className="flex flex-col gap-2">
      <h3 id="not-counted" className="font-medium">
        Not counted
      </h3>
      <p className="max-w-3xl text-sm text-muted">
        Other money that came into a 3a Account, such as interest. A payment from an Account of
        yours counts once it is linked as a Transfer: open it to link it.
      </p>
      <DataTable
        label="Money into a 3a not counted"
        empty="Nothing left out."
        head={
          <>
            <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
            <th className={DATA_HEAD_CLASS}>Transaction</th>
            <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
          </>
        }
      >
        {amounts.map(({ transaction, lineId, amountMinor }) => (
          <tr key={lineId ?? transaction.id} className={DATA_LINK_ROW_CLASS}>
            <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>
              {fmt.date(transaction.bookingDate)}
            </td>
            <td className={DATA_NAME_CLASS}>
              <Link href={`/transactions/${transaction.id}`} className={DATA_ROW_LINK_CLASS}>
                <TransactionSummary transaction={transaction} fmt={fmt} hasDate />
              </Link>
            </td>
            <td className={`${DATA_NUMBER_CLASS} font-medium`}>
              {fmt.amount(amountMinor, { currency: transaction.currency })}
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}
