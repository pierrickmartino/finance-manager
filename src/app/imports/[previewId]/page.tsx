import { TransactionAmount } from '@/components/transaction-amount';
import {
  DATA_DATE_CLASS,
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DataTable,
} from '@/components/data-table';
import { BackLink } from '@/components/links';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { accountHref } from '@/lib/accounts/links';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import { BundledDetails } from '@/components/bundled-details';
import { NotFoundError } from '@/server/services/errors';
import {
  getImportPreview,
  StalePreviewError,
  type EntryStatus,
  type ImportPreview,
} from '@/server/services/imports';
import { commitImportAction, discardImportAction, importOutcomeAction } from '../actions';
import { CommitImportForm } from './commit-import-form';
import { ImportChoicesProvider, ReconciliationOfChoices } from './import-choices';
import { ManualMatches } from './manual-matches';
import { NearDuplicates } from './near-duplicates';
import { RuleClassificationCell } from './rule-classification';
import { TransferCandidates } from './transfer-candidates';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';

export const metadata: Metadata = { title: 'Import preview · Finance Manager' };

const STATUS_LABELS: Record<EntryStatus, string> = {
  new: 'New',
  duplicate: 'Already imported',
  manual_match: 'Possible Manual transaction',
  near_duplicate: 'Possible duplicate',
};

const STATUS_CLASSES: Record<EntryStatus, string | undefined> = {
  new: undefined,
  duplicate: 'text-muted',
  manual_match: 'bg-accent-tint',
  near_duplicate: 'bg-warning-tint',
};

interface PreviewPageProps {
  params: Promise<{ previewId: string }>;
}

/** The preview, or why it can't be shown any more; the 404 page once it is gone. */
async function loadPreview(previewId: string): Promise<ImportPreview | StalePreviewError> {
  try {
    return await getImportPreview(await getServiceContext(), previewId);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    if (error instanceof StalePreviewError) return error;
    throw error;
  }
}

/** Shown in place of a preview read with another Import format than the Account now has. */
function StalePreview({ message, accountId }: { message: string; accountId: string }) {
  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="Import preview" />
      <p role="alert" className="text-sm text-negative">
        {message}
      </p>
      <Link
        href={accountHref(accountId, { tab: 'manage' })}
        className={`touch-target ${SECONDARY_BUTTON_CLASS} self-start`}
      >
        Go to the Account
      </Link>
    </section>
  );
}

interface PreviewSummaryProps {
  preview: ImportPreview;
  money: (minor: number | null) => string;
}

/** The file's balances, and how many of its entries are new, known or need a choice. */
function PreviewSummary({ preview, money }: PreviewSummaryProps) {
  const { statement, counts, entries } = preview;
  const manualMatchCount = entries.filter((entry) => entry.status === 'manual_match').length;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
      <dt className="text-muted">
        {preview.isOpeningBalanceDerived
          ? 'Opening balance (derived from the closing balance)'
          : 'Opening balance'}
      </dt>
      <dd className="tabular-nums">{money(statement.openingBalanceMinor)}</dd>
      <dt className="text-muted">Closing balance</dt>
      <dd className="tabular-nums">{money(statement.closingBalanceMinor)}</dd>
      <dt className="text-muted">New</dt>
      <dd>{counts.new}</dd>
      <dt className="text-muted">Already imported (skipped)</dt>
      <dd>{counts.duplicate}</dd>
      <dt className="text-muted">Possible Manual transactions</dt>
      <dd>{manualMatchCount}</dd>
      <dt className="text-muted">Possible duplicates</dt>
      <dd>{counts.nearDuplicate}</dd>
    </dl>
  );
}

export default async function ImportPreviewPage({ params }: PreviewPageProps) {
  const { previewId } = await params;
  const preview = await loadPreview(previewId);
  if (preview instanceof StalePreviewError) {
    return <StalePreview message={preview.message} accountId={preview.accountId} />;
  }
  const [account, fmt] = await Promise.all([
    getAccount(await getServiceContext(), preview.accountId),
    getFormatter(),
  ]);
  const money = (minor: number | null) =>
    minor === null ? '—' : fmt.amount(minor, { currency: account.currency });
  const { statement } = preview;
  const withManualMatches = preview.entries.filter((entry) => entry.status === 'manual_match');

  return (
    <ImportChoicesProvider
      manualMatchCount={withManualMatches.length}
      outcomeOf={importOutcomeAction.bind(null, preview.id)}
      initialOutcome={{
        addedCount: preview.added.length,
        linkedCount: preview.linked.length,
        reconciliation: preview.reconciliation,
      }}
    >
      <section className="flex flex-col gap-6">
        <PageHeader
          title="Import preview"
          back={<BackLink href={accountHref(account.id, { tab: 'manage' })} place={account.name} />}
          context={
            <p>
              {preview.fileName} into {account.name}
              {statement.from && statement.to && (
                <>
                  {' '}
                  · {fmt.date(statement.from)} – {fmt.date(statement.to)}
                </>
              )}
            </p>
          }
        />

        <PreviewSummary preview={preview} money={money} />

        <ReconciliationOfChoices
          currency={account.currency}
          isOpeningBalanceDerived={preview.isOpeningBalanceDerived}
        />

        <DataTable
          label="Entries"
          empty="The file holds no entries."
          head={
            <>
              <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
              <th className={DATA_HEAD_CLASS}>Counterparty</th>
              <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Reference</th>
              <th className={DATA_HEAD_CLASS}>Status</th>
              <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Classification (Rules)</th>
              <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
            </>
          }
        >
          {preview.entries.map((entry) => (
            <tr key={entry.fingerprint} className={STATUS_CLASSES[entry.status]}>
              <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>
                {fmt.date(entry.bookingDate)}
              </td>
              <td className={`${DATA_CELL_CLASS} break-words`}>
                {entry.counterpartyName ?? '—'}
                {entry.paymentReference && (
                  <div className="text-xs text-muted">{entry.paymentReference}</div>
                )}
                {entry.counterpartyIban && (
                  <div className="font-mono text-xs break-all text-muted">
                    {entry.counterpartyIban}
                  </div>
                )}
                {entry.bundledDetails && (
                  <BundledDetails
                    details={entry.bundledDetails}
                    formatAmount={(minor) =>
                      fmt.amount(minor, { currency: account.currency, hasPlus: true })
                    }
                  />
                )}
                <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                  {fmt.date(entry.bookingDate)}
                </div>
                {entry.classification && (
                  <div className={DATA_PHONE_LINE_CLASS}>
                    <RuleClassificationCell classification={entry.classification} />
                  </div>
                )}
              </td>
              <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS} font-mono text-xs`}>
                {entry.bankReference ?? '—'}
              </td>
              <td className={DATA_CELL_CLASS}>
                {STATUS_LABELS[entry.status]}
                {entry.transferCandidates.length > 0 && (
                  <div className="text-xs text-info">Possible Transfer</div>
                )}
              </td>
              <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>
                <RuleClassificationCell classification={entry.classification} />
              </td>
              <td className={`${DATA_NUMBER_CLASS} font-medium`}>
                <TransactionAmount
                  minor={entry.amountMinor}
                  currency={account.currency}
                  fmt={fmt}
                  isQuiet={entry.status === 'duplicate'}
                />
              </td>
            </tr>
          ))}
        </DataTable>

        <CommitImportForm
          proposedOpening={
            preview.proposedOpeningBalance
              ? `${money(preview.proposedOpeningBalance.amountMinor)} on ${fmt.date(preview.proposedOpeningBalance.date)}`
              : null
          }
          commit={commitImportAction.bind(null, preview.id)}
          discard={discardImportAction.bind(null, preview.id, account.id)}
        >
          <ManualMatches entries={withManualMatches} currency={account.currency} />
          <NearDuplicates
            entries={preview.entries.filter((entry) => entry.status === 'near_duplicate')}
            currency={account.currency}
            fmt={fmt}
          />
          <TransferCandidates entries={preview.entries} currency={account.currency} fmt={fmt} />
        </CommitImportForm>
      </section>
    </ImportChoicesProvider>
  );
}
