import Link from 'next/link';
import { INFO_NOTICE_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { Account } from '@/server/services/accounts';

/**
 * The Ledger of an Account with neither Transactions nor Balance snapshots: why it is empty,
 * and where to fill it (Import or Manual transactions, on the Manage tab).
 */
export function LedgerEmpty({ account }: { account: Account }) {
  const action = account.importFormat
    ? 'Import a file or add Manual transactions'
    : 'Add Manual transactions';
  return (
    <section aria-label="Ledger" className={INFO_NOTICE_CLASS}>
      <p className="font-medium text-ink">This Ledger is empty.</p>
      <p className="mt-1">
        This Account has no Transactions and no Balance snapshots yet.
        {account.archivedAt === null && (
          <>
            {' '}
            <Link
              href={accountHref(account.id, { tab: 'manage' })}
              className="underline hover:text-ink"
            >
              {action}
            </Link>{' '}
            on the Manage tab.
          </>
        )}
      </p>
    </section>
  );
}
