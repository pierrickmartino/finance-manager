import type { Metadata } from 'next';
import Link from 'next/link';
import { accountHref } from '@/lib/accounts/links';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import { BundledDetails } from '@/components/bundled-details';
import { NotFoundError } from '@/server/services/errors';
import { getImportPreview, type EntryStatus, type ImportPreview } from '@/server/services/imports';
import { commitImportAction, discardImportAction, importOutcomeAction } from '../actions';
import { CommitImportForm } from './commit-import-form';
import { ImportChoicesProvider, ReconciliationOfChoices } from './import-choices';
import { ManualMatches } from './manual-matches';
import { NearDuplicates } from './near-duplicates';
import { RuleClassificationCell } from './rule-classification';
import { TransferCandidates } from './transfer-candidates';
import { PAGE_TITLE_CLASS } from '@/components/surface';

export const metadata: Metadata = { title: 'Import preview · Finance Manager' };

const CELL = 'px-3 py-2 text-left align-top';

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

async function loadPreview(previewId: string): Promise<ImportPreview> {
  try {
    return await getImportPreview(await getServiceContext(), previewId);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

export default async function ImportPreviewPage({ params }: PreviewPageProps) {
  const { previewId } = await params;
  const preview = await loadPreview(previewId);
  const [account, fmt] = await Promise.all([
    getAccount(await getServiceContext(), preview.accountId),
    getFormatter(),
  ]);
  const money = (minor: number | null) =>
    minor === null ? '—' : fmt.amount(minor, { currency: account.currency });
  const { statement, counts } = preview;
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
        <div className="flex flex-col gap-1">
          <Link
            href={accountHref(account.id, { tab: 'manage' })}
            className="text-sm text-muted hover:underline"
          >
            ← {account.name}
          </Link>
          <h1 className={PAGE_TITLE_CLASS}>Import preview</h1>
          <p className="text-sm text-ink-soft">
            {preview.fileName} into {account.name}
            {statement.from && statement.to && (
              <>
                {' '}
                · {fmt.date(statement.from)} – {fmt.date(statement.to)}
              </>
            )}
          </p>
        </div>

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
          <dd>{withManualMatches.length}</dd>
          <dt className="text-muted">Possible duplicates</dt>
          <dd>{counts.nearDuplicate}</dd>
        </dl>

        <ReconciliationOfChoices
          currency={account.currency}
          isOpeningBalanceDerived={preview.isOpeningBalanceDerived}
        />

        <div className="overflow-x-auto">
          <table aria-label="Entries" className="w-full text-sm">
            <thead className="border-b border-rule">
              <tr>
                <th className={CELL}>Booking date</th>
                <th className={CELL}>Counterparty</th>
                <th className={CELL}>Reference</th>
                <th className={`${CELL} text-right`}>Amount</th>
                <th className={CELL}>Status</th>
                <th className={CELL}>Classification (Rules)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {preview.entries.map((entry) => (
                <tr key={entry.fingerprint} className={STATUS_CLASSES[entry.status]}>
                  <td className={CELL}>{fmt.date(entry.bookingDate)}</td>
                  <td className={CELL}>
                    {entry.counterpartyName ?? '—'}
                    {entry.paymentReference && (
                      <div className="text-xs text-muted">{entry.paymentReference}</div>
                    )}
                    {entry.counterpartyIban && (
                      <div className="font-mono text-xs text-muted">{entry.counterpartyIban}</div>
                    )}
                    {entry.bundledDetails && (
                      <BundledDetails details={entry.bundledDetails} formatAmount={money} />
                    )}
                  </td>
                  <td className={`${CELL} font-mono text-xs`}>{entry.bankReference ?? '—'}</td>
                  <td className={`${CELL} text-right tabular-nums`}>{money(entry.amountMinor)}</td>
                  <td className={CELL}>
                    {STATUS_LABELS[entry.status]}
                    {entry.transferCandidates.length > 0 && (
                      <div className="text-xs text-info">Possible Transfer</div>
                    )}
                  </td>
                  <td className={CELL}>
                    <RuleClassificationCell classification={entry.classification} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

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
