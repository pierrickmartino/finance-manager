import { InnerLink } from '@/components/inner-link';
import { WARNING_NOTICE_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { manageSectionHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import type { Account } from '@/server/services/accounts';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { describeMismatch, mismatchLedgerHref } from '../snapshot-mismatches';
import { lastMatchBeforeMismatch } from './mismatch-search';

interface MismatchNoticeProps {
  account: Account;
  /** Every Balance snapshot of the Account, each checked against its computed balance. */
  snapshots: readonly SnapshotCheck[];
  fmt: Formatter;
}

const LINK_CLASS = `font-medium ${TEXT_LINK_CLASS}`;

/**
 * On an Account's own page: the Balance snapshots its computed balance disagrees with, each linked
 * to its row in the Ledger, then where to look for the cause and where to correct a snapshot.
 * Nothing when they all agree. A `status`: the page's standing state, not an alert.
 */
export function MismatchNotice({ account, snapshots, fmt }: MismatchNoticeProps) {
  const mismatches = snapshots.filter((check) => check.isMismatch);
  if (mismatches.length === 0) return null;
  const lastMatch = lastMatchBeforeMismatch(snapshots);
  return (
    <div role="status" className={`flex flex-col gap-1 ${WARNING_NOTICE_CLASS}`}>
      <p className="font-medium text-balance">
        {mismatches.length === 1
          ? 'A Balance snapshot differs from the computed balance.'
          : `${mismatches.length} Balance snapshots differ from the computed balance.`}
      </p>
      <ul className="list-disc pl-5">
        {mismatches.map((check) => (
          <li key={check.id}>
            {describeMismatch(check, account.currency, fmt)}{' '}
            <InnerLink href={mismatchLedgerHref(check)} className={LINK_CLASS}>
              See the Ledger around {fmt.date(check.date)}
            </InnerLink>
          </li>
        ))}
      </ul>
      <p className="text-pretty">
        {lastMatch
          ? `The balances last agreed on ${fmt.date(lastMatch)}: look for a missing or wrong Transaction after that day.`
          : 'Look for a missing or wrong Transaction up to that day.'}{' '}
        If the snapshot itself is wrong, delete it under{' '}
        <InnerLink href={manageSectionHref(account.id, 'balance-snapshots')} className={LINK_CLASS}>
          Balance snapshots
        </InnerLink>
        .
      </p>
    </div>
  );
}
