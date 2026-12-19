import Link from 'next/link';
import { AddDrawer } from '@/components/add-drawer';
import { INFO_NOTICE_CLASS } from '@/components/surface';
import { addHref } from '@/lib/add-param';
import { CreateBalanceSnapshotForm } from './create-balance-snapshot-form';
import { CreateManualTransactionForm } from './create-manual-transaction-form';
import type { AccountChoice } from './fixed-account-field';

const MANUAL_TRANSACTION_DESCRIPTION =
  'A Transaction entered by hand, for an Account with no usable bank export or a period its export doesn’t cover.';

interface AddDrawersProps {
  account: AccountChoice & { archivedAt: Date | null };
  /** Today in Swiss time: the Manual transaction's first date. */
  today: string;
}

/**
 * An Account page's Add drawers (`?add=manual-transaction`, `?add=balance-snapshot`), both on
 * that Account, fixed. An archived Account takes no new Manual transaction: its drawer says so.
 */
export function AddDrawers({ account, today }: AddDrawersProps) {
  const choice: AccountChoice = { id: account.id, name: account.name, currency: account.currency };
  return (
    <>
      <AddDrawer
        kind="manual-transaction"
        title="Add Manual transaction"
        description={MANUAL_TRANSACTION_DESCRIPTION}
        canAddAnother
      >
        {account.archivedAt ? (
          <p className={INFO_NOTICE_CLASS}>
            This Account is archived: Manual transactions can no longer be added to it.
          </p>
        ) : (
          <CreateManualTransactionForm account={choice} today={today} />
        )}
      </AddDrawer>
      <AddDrawer
        kind="balance-snapshot"
        title="Add Balance snapshot"
        description="The balance the bank stated on a day, checked against the computed one."
      >
        <CreateBalanceSnapshotForm account={choice} />
      </AddDrawer>
    </>
  );
}

interface ManualTransactionDrawerProps {
  /** The Accounts that aren't archived, to choose among. */
  accounts: readonly AccountChoice[];
  today: string;
}

/**
 * The Transactions list's Add drawer (`?add=manual-transaction`): a Manual transaction on an
 * Account chosen among those that aren't archived. With none, it says so and links to adding one.
 */
export function ManualTransactionDrawer({ accounts, today }: ManualTransactionDrawerProps) {
  return (
    <AddDrawer
      kind="manual-transaction"
      title="Add Manual transaction"
      description={MANUAL_TRANSACTION_DESCRIPTION}
      canAddAnother
    >
      {accounts.length > 0 ? (
        <CreateManualTransactionForm accounts={accounts} today={today} />
      ) : (
        <p className={INFO_NOTICE_CLASS}>
          No Account takes a Manual transaction: there is none that isn’t archived.{' '}
          <Link
            href={addHref('/accounts', '', 'account')}
            className="font-medium text-ink underline hover:no-underline"
          >
            Add Account
          </Link>
        </p>
      )}
    </AddDrawer>
  );
}
