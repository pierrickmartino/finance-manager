import Link from 'next/link';
import { WARNING_NOTICE_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import { presetReaching } from '@/lib/analytics/period';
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
 * The Account's Ledger over the shortest Period reaching back to the snapshot's date, where the
 * snapshot stands flagged among the Transactions around it.
 */
export function mismatchLedgerHref(check: SnapshotCheck, today: string): string {
  return accountHref(check.accountId, { period: presetReaching(check.date, today) });
}

interface SnapshotMismatchesProps {
  mismatches: SnapshotCheck[];
  /** The Accounts the mismatches belong to. */
  accounts: Account[];
  fmt: Formatter;
  /**
   * In the overview, each line names its Account, linked to its Ledger around the snapshot's date
   * (on `today`).
   */
  showAccountNames?: boolean;
  today?: string;
}

/**
 * The warning shown when computed balances disagree with Balance snapshots (spec 43): a sign of
 * missing or wrong Manual transactions. Renders nothing when everything agrees. A `status`, not
 * an alert: it is the page's standing state, so it is announced when it changes, not on each load.
 */
export function SnapshotMismatches({
  mismatches,
  accounts,
  fmt,
  showAccountNames = false,
  today,
}: SnapshotMismatchesProps) {
  if (mismatches.length === 0) return null;
  const byId = new Map(accounts.map((account) => [account.id, account]));
  if (showAccountNames && today) {
    return <MismatchSummary mismatches={mismatches} byId={byId} today={today} />;
  }
  return (
    <div role="status" className={`flex flex-col gap-1 text-sm ${WARNING_NOTICE_CLASS}`}>
      <p className="font-medium">
        {mismatches.length === 1
          ? 'A Balance snapshot differs from the computed balance.'
          : `${mismatches.length} Balance snapshots differ from the computed balance.`}
      </p>
      <ul className="list-disc pl-5">
        {mismatches.map((check) => {
          const account = byId.get(check.accountId);
          if (!account) return null;
          return (
            <li key={check.id}>
              {showAccountNames && (
                <>
                  <Link
                    href={today ? mismatchLedgerHref(check, today) : `/accounts/${account.id}`}
                    className="font-medium underline"
                  >
                    {account.name}
                  </Link>
                  :{' '}
                </>
              )}
              {describeMismatch(check, account.currency, fmt)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * The overview's one line: how many Balance snapshots differ and in which Accounts, each linked to
 * its Ledger around its (first) mismatched snapshot. The figures are in the Account's own pane.
 */
function MismatchSummary({
  mismatches,
  byId,
  today,
}: {
  mismatches: SnapshotCheck[];
  byId: ReadonlyMap<string, Account>;
  today: string;
}) {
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
          <Link href={mismatchLedgerHref(check, today)} className="font-medium underline">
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
  today: string;
  fmt: Formatter;
}

/**
 * In an Account's detail pane: its own Balance snapshot mismatches, each with the way to look into
 * it, its Ledger around the snapshot's date. Renders nothing when its snapshots agree.
 */
export function AccountMismatchNotice({
  mismatches,
  currency,
  today,
  fmt,
}: AccountMismatchNoticeProps) {
  if (mismatches.length === 0) return null;
  return (
    <div className={`flex flex-col gap-2 text-sm ${WARNING_NOTICE_CLASS}`}>
      {mismatches.map((check) => (
        <p key={check.id}>
          {describeMismatch(check, currency, fmt)}{' '}
          <Link href={mismatchLedgerHref(check, today)} className="font-medium underline">
            See the Ledger around {fmt.date(check.date)}
          </Link>
        </p>
      ))}
    </div>
  );
}
