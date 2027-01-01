import { SECTION_TITLE_CLASS, GO_LINK_CLASS } from '@/components/surface';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { IMPORT_FORMAT_LABELS, type Account } from '@/server/services/accounts';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { listImports } from '@/server/services/imports';
import { listManualTransactions } from '@/server/services/transactions/manual';
import { previewImportAction } from '../../imports/actions';
import { ImportFileForm } from '../../imports/import-file-form';
import { ImportsTable } from '../../imports/imports-table';
import { BalanceSnapshotsSection } from './balance-snapshots-section';
import { ManualTransactionsSection } from './manual-transactions-section';

interface ManageTabProps {
  account: Account;
  snapshots: SnapshotCheck[];
  /** Every Manual transaction (`?manual=all`), not only the latest ones. */
  showsAllManual: boolean;
  /** The Ledger's Period in the URL, kept by the tab's links. */
  period: PeriodPreset | undefined;
  fmt: Formatter;
}

/** The sections a long list of Imports pushes out of view (their headings' ids). */
const SECTIONS_BELOW = [
  { id: 'balance-snapshots', label: 'Balance snapshots' },
  { id: 'manual-transactions', label: 'Manual transactions' },
] as const;

/** Imports past this fill a screen, so the sections under them get links of their own. */
const LONG_IMPORTS = 10;

/**
 * The Account page's Manage tab: its Import form, Imports (past a screenful, with links to the
 * sections under them), Balance snapshots and latest Manual transactions, the work that fills the Ledger. Its settings and Archive
 * are in the page's Edit drawer. Only the Import form's button is primary.
 */
export async function ManageTab({
  account,
  snapshots,
  showsAllManual,
  period,
  fmt,
}: ManageTabProps) {
  const ctx = await getServiceContext();
  const [imports, manualTransactions] = await Promise.all([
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
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="imports" className={SECTION_TITLE_CLASS}>
            Imports
          </h2>
          {imports.length > LONG_IMPORTS && (
            <nav aria-label="Sections under the Imports" className="flex flex-wrap gap-x-4 gap-y-1">
              {SECTIONS_BELOW.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className={`pointer-coarse:py-3 ${GO_LINK_CLASS}`}
                >
                  {section.label}
                </a>
              ))}
            </nav>
          )}
        </div>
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
    </>
  );
}
