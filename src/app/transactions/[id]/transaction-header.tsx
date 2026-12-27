import { TransactionAmount } from '@/components/transaction-amount';
import { Logo } from '@/components/logo';
import {
  BADGE_CLASS,
  TEXT_LINK_CLASS,
  HEADLINE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { GuardedLink } from '@/components/unsaved-changes';
import type { ReactNode } from 'react';
import type { Formatter } from '@/lib/format';
import type { TransactionDetail } from '@/server/services/transactions';
import { transactionName } from '../transaction-display';
import { TransactionMorph } from '../transaction-morph';
import { DETAIL_HEADER_CLASS, DETAIL_HEADER_TITLE_CLASS } from './detail-layout';
import type { StatusBadge } from './transaction-badges';

interface TransactionHeaderProps {
  transaction: TransactionDetail;
  badges: StatusBadge[];
  fmt: Formatter;
  /** What can be done to the Transaction as a whole, e.g. edit its details or delete it. */
  actions: ReactNode;
  /** Where it shows: on the Transaction detail, or in the Transaction drawer (ADR-0012). */
  morphPart: 'detail' | 'drawer';
}

/**
 * What happened, in one strip: who, when and on which Account, its status, how much, and the
 * actions on the whole Transaction. Kept short so the page's room goes to the work below it.
 */
export function TransactionHeader({
  transaction,
  badges,
  fmt,
  actions,
  morphPart,
}: TransactionHeaderProps) {
  const name = transactionName(transaction);
  return (
    <TransactionMorph transactionId={transaction.id} part={morphPart}>
      <header aria-label="Transaction" className={DETAIL_HEADER_CLASS}>
        <Logo name={name} logoUrl={null} />
        <div className={DETAIL_HEADER_TITLE_CLASS}>
          <h1 className={`${SECTION_TITLE_CLASS} line-clamp-2 break-words`} title={name}>
            {name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted">
            <span>
              {fmt.date(transaction.bookingDate)} ·{' '}
              <GuardedLink href={`/accounts/${transaction.accountId}`} className={TEXT_LINK_CLASS}>
                {transaction.accountName}
              </GuardedLink>
            </span>
            <ul aria-label="Status" className="flex flex-wrap gap-1.5">
              {badges.map((badge) => (
                <li key={badge.label} className={BADGE_CLASS[badge.tone]}>
                  {badge.label}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className={`${HEADLINE_AMOUNT_CLASS} whitespace-nowrap`}>
          <TransactionAmount
            minor={transaction.amountMinor}
            currency={transaction.currency}
            fmt={fmt}
          />
        </p>
        <div className="flex items-center gap-3 empty:hidden">{actions}</div>
      </header>
    </TransactionMorph>
  );
}
