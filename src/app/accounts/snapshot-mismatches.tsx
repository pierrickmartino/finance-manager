import Link from 'next/link';
import { WARNING_NOTICE_CLASS } from '@/components/surface';
import { accountHref, snapshotRowId } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import type { Account } from '@/server/services/accounts';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';

/**
 * One mismatch in words: what the bank says, what the app computes, and by how much the computed
 * balance is higher or lower (the difference is computed minus snapshot).
 */
export function describeMismatch(check: SnapshotCheck, currency: string, fmt: Formatter): string {
  const amount = (minor: number) => fmt.amount(minor, { currency });
  const difference = check.differenceMinor ?? 0;
  return (
    `On ${fmt.date(check.date)} the Balance snapshot says ${amount(check.balanceMinor)}, ` +
    `but the computed balance is ${amount(check.computedMinor ?? 0)}, ` +
    `${amount(Math.abs(difference))} ${difference > 0 ? 'higher' : 'lower'}.`
  );
}

/**
 * The Account's Ledger at the snapshot's row, flagged among the Transactions around it. Over All
 * time: a shorter Period may start before the Account's data, which its Ledger then doesn't offer.
 */
export function mismatchLedgerHref(check: SnapshotCheck): string {
  const ledger = accountHref(check.accountId, { period: 'all-time', tile: 'ledger' });
  return `${ledger}#${snapshotRowId(check.date)}`;
}

interface SnapshotMismatchesProps {
  mismatches: SnapshotCheck[];
  /** The Accounts the mismatches belong to. */
  accounts: Account[];
}

/**
 * The overview's warning that computed balances disagree with Balance snapshots (spec 43), a sign
 * of missing or wrong Transactions, in one line: how many differ and in which Accounts, each linked
 * to its Ledger at its (first) mismatched snapshot. The figures are in the Account's own pane.
 * Renders nothing when everything agrees. A `status`, not an alert: it is the page's standing
 * state, so it is announced when it changes, not on each load.
 */
export function SnapshotMismatches({ mismatches, accounts }: SnapshotMismatchesProps) {
  if (mismatches.length === 0) return null;
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const firstByAccount = new Map<string, SnapshotCheck>();
  for (const check of mismatches) {
    if (!firstByAccount.has(check.accountId)) firstByAccount.set(check.accountId, check);
  }
  const entries = [...firstByAccount.values()].flatMap((check) => {
    const account = byId.get(check.accountId);
    return account ? [{ check, account }] : [];
  });
  return (
    <p role="status" className={`text-sm ${WARNING_NOTICE_CLASS}`}>
      {mismatches.length === 1
        ? 'A Balance snapshot differs from the computed balance: '
        : `${mismatches.length} Balance snapshots differ from the computed balance: `}
      {entries.map(({ check, account }, index) => (
        <span key={account.id}>
          {index > 0 && ', '}
          <Link href={mismatchLedgerHref(check)} className="font-medium underline">
            {account.name}
          </Link>
        </span>
      ))}
      .
    </p>
  );
}

interface AccountMismatchNoticeProps {
  /** The selected Account's mismatches. */
  mismatches: SnapshotCheck[];
  currency: string;
  fmt: Formatter;
}

/**
 * In an Account's detail pane: its own Balance snapshot mismatches, each with the way to look into
 * it, its Ledger around the snapshot's date. Renders nothing when its snapshots agree.
 */
export function AccountMismatchNotice({ mismatches, currency, fmt }: AccountMismatchNoticeProps) {
  if (mismatches.length === 0) return null;
  return (
    <div className={`flex flex-col gap-2 text-sm ${WARNING_NOTICE_CLASS}`}>
      {mismatches.map((check) => (
        <p key={check.id}>
          {describeMismatch(check, currency, fmt)}{' '}
          <Link href={mismatchLedgerHref(check)} className="font-medium underline">
            See the Ledger around {fmt.date(check.date)}
          </Link>
        </p>
      ))}
    </div>
  );
}
