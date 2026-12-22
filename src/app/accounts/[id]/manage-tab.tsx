import { SECTION_TITLE_CLASS } from '@/components/surface';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { IMPORT_FORMAT_LABELS, type Account } from '@/server/services/accounts';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { listBanks } from '@/server/services/banks';
import { listHolders } from '@/server/services/pension';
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
import { SettingsFold } from './settings-fold';

interface ManageTabProps {
  account: Account;
  snapshots: SnapshotCheck[];
  /** Every Manual transaction (`?manual=all`), not only the latest ones. */
  showsAllManual: boolean;
  /** The Ledger's Period in the URL, kept by the tab's links. */
  period: PeriodPreset | undefined;
  fmt: Formatter;
}

/** The Manage tab's sections, as its index links to them (their headings' ids). */
function sectionsOf(account: Account): { id: string; label: string }[] {
  const canImport = account.importFormat !== null && account.archivedAt === null;
  return [
    ...(canImport ? [{ id: 'import-file', label: 'Import a file' }] : []),
    { id: 'imports', label: 'Imports' },
    { id: 'balance-snapshots', label: 'Balance snapshots' },
    { id: 'manual-transactions', label: 'Manual transactions' },
    { id: 'settings', label: 'Settings' },
  ];
}

/**
 * The Account page's Manage tab: an index of its sections, then its Import form, Imports, Balance
 * snapshots and latest Manual transactions, the work that fills the Ledger. Its settings and Archive,
 * rarely needed, wait folded at the end. Only the Import form's button is primary.
 */
export async function ManageTab({
  account,
  snapshots,
  showsAllManual,
  period,
  fmt,
}: ManageTabProps) {
  const ctx = await getServiceContext();
  const [banks, holders, imports, manualTransactions] = await Promise.all([
    listBanks(ctx),
    listHolders(ctx),
    listImports(ctx, account.id),
    listManualTransactions(ctx, account.id),
  ]);
  return (
    <>
      <nav aria-label="Manage sections" className="-mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {sectionsOf(account).map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="text-ink-soft hover:text-ink hover:underline pointer-coarse:py-3"
          >
            {section.label}
          </a>
        ))}
      </nav>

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

      <BalanceSnapshotsSection account={account} snapshots={snapshots} fmt={fmt} />

      <ManualTransactionsSection
        account={account}
        transactions={manualTransactions}
        showsAll={showsAllManual}
        period={period}
        fmt={fmt}
      />

      <SettingsFold
        summary={
          <>
            <h2 id="settings" className={`${SECTION_TITLE_CLASS} inline`}>
              Settings
            </h2>
            <span className="ml-2 text-sm text-muted group-open:hidden">
              Bank, name, kind, Currency, {account.kind === '3a' && 'Holder, '}IBAN, Import format,
              opening balance, Archive
            </span>
          </>
        }
      >
        <div className="flex flex-col gap-6 pt-3">
          <AccountForm
            key={JSON.stringify(account)}
            banks={banks}
            holders={holders}
            account={account}
            action={updateAccountAction.bind(null, account.id)}
            submitLabel="Save"
            submitTone="secondary"
          />
          {!account.archivedAt && (
            <ArchiveAccountButton action={archiveAccountAction.bind(null, account.id)} />
          )}
        </div>
      </SettingsFold>
    </>
  );
}
