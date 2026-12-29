import { InnerLink } from '@/components/inner-link';
import { INFO_NOTICE_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { accountAddHref, manageSectionHref } from '@/lib/accounts/links';
import type { Account } from '@/server/services/accounts';

/**
 * The Ledger of an Account with neither Transactions nor Balance snapshots: says it is empty, and
 * opens what fills it: its Import form when it has an Import format, else its Add drawers.
 */
export function LedgerEmpty({ account }: { account: Account }) {
  return (
    <section aria-label="Ledger" className={INFO_NOTICE_CLASS}>
      <p className="font-medium text-ink">This Ledger is empty.</p>
      <p className="mt-1">This Account has no Transactions and no Balance snapshots yet.</p>
      {account.archivedAt === null && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pointer-coarse:gap-y-3">
          {account.importFormat && (
            <li>
              <InnerLink
                href={manageSectionHref(account.id, 'import-file')}
                className={TEXT_LINK_CLASS}
              >
                Import a file
              </InnerLink>
            </li>
          )}
          <li>
            <InnerLink
              href={accountAddHref(account.id, 'manual-transaction')}
              scroll={false}
              className={TEXT_LINK_CLASS}
            >
              Add a Manual transaction
            </InnerLink>
          </li>
          <li>
            <InnerLink
              href={accountAddHref(account.id, 'balance-snapshot')}
              scroll={false}
              className={TEXT_LINK_CLASS}
            >
              Add a Balance snapshot
            </InnerLink>
          </li>
        </ul>
      )}
    </section>
  );
}
