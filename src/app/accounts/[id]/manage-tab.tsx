import { SECTION_TITLE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { IMPORT_FORMAT_LABELS, type Account } from '@/server/services/accounts';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { listBanks } from '@/server/services/banks';
import { swissToday } from '@/server/services/fx/dates';
import { listImports } from '@/server/services/imports';
import { listManualTransactions } from '@/server/services/transactions/manual';
import { previewImportAction } from '../../imports/actions';
import { ImportFileForm } from '../../imports/import-file-form';
import { ImportsTable } from '../../imports/imports-table';
import { AccountForm } from '../account-form';
import { archiveAccountAction, updateAccountAction } from '../actions';
import { ArchiveAccountButton } from './archive-account-button';
import { BalanceSnapshotsSection } from './balance-snapshots-section';
import { ManualTransactionsSection } from './manual-transactions-section';

interface ManageTabProps {
  account: Account;
  snapshots: SnapshotCheck[];
  fmt: Formatter;
}

/**
 * The Account page's Manage tab: its Imports, Manual transactions, Balance snapshots, settings
 * and Archive, in that order.
 */
export async function ManageTab({ account, snapshots, fmt }: ManageTabProps) {
  const ctx = await getServiceContext();
  const [banks, imports, manualTransactions] = await Promise.all([
    listBanks(ctx),
    listImports(ctx, account.id),
    listManualTransactions(ctx, account.id),
  ]);
  return (
    <>
      {account.importFormat && !account.archivedAt && (
        <section aria-labelledby="import-file" className="flex flex-col gap-3">
          <h2 id="import-file" className={SECTION_TITLE_CLASS}>
            Import a file
          </h2>
          <ImportFileForm
            formatLabel={IMPORT_FORMAT_LABELS[account.importFormat]}
            action={previewImportAction.bind(null, account.id)}
          />
        </section>
      )}

      <section aria-labelledby="imports" className="flex flex-col gap-3">
        <h2 id="imports" className={SECTION_TITLE_CLASS}>
          Imports
        </h2>
        <ImportsTable imports={imports} fmt={fmt} />
      </section>

      <ManualTransactionsSection
        account={account}
        transactions={manualTransactions}
        fmt={fmt}
        today={swissToday()}
      />

      <BalanceSnapshotsSection account={account} snapshots={snapshots} fmt={fmt} />

      <AccountForm
        key={JSON.stringify(account)}
        banks={banks}
        account={account}
        action={updateAccountAction.bind(null, account.id)}
        submitLabel="Save"
      />

      {!account.archivedAt && (
        <ArchiveAccountButton action={archiveAccountAction.bind(null, account.id)} />
      )}
    </>
  );
}
