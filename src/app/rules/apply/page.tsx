import { TransactionAmount } from '@/components/transaction-amount';
import {
  DATA_DATE_CLASS,
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DATA_LINK_ROW_CLASS,
  DATA_ROW_LINK_CLASS,
  DataTable,
} from '@/components/data-table';
import { CHECK_LABEL_CLASS, ROW_LINK_IN_GROUP_CLASS } from '@/components/surface';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChoiceField } from '@/components/choice-field';
import { DateInputField } from '@/components/date-field';
import { TextField } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { readOnce, titled } from '@/server/page-metadata';
import { listAccounts } from '@/server/services/accounts';
import { ServiceError } from '@/server/services/errors';
import {
  getRule,
  MAX_PREVIEW_ROWS,
  previewApplyRules,
  type ApplyRulesPreview,
  type RuleFieldChange,
} from '@/server/services/rules';
import { applyRulesAction } from '../actions';
import { ApplyForm } from './apply-form';
import { applyInputOf, readApplyValues, type ApplyValues } from './apply-search';

const FIELD_LABELS: Record<RuleFieldChange['field'], string> = {
  payee: 'Payee',
  category: 'Category',
  tags: 'Tags',
};

interface ApplyPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** The Rule the page applies; null when it applies them all, or the Rule is gone. */
const loadRule = readOnce(async (ruleId: string) =>
  ruleId ? getRule(await getServiceContext(), ruleId).catch(ignoreServiceError) : null,
);

const applyTitle = (rule: { name: string } | null): string =>
  rule ? `Apply “${rule.name}”` : 'Apply all Rules';

export async function generateMetadata({ searchParams }: ApplyPageProps): Promise<Metadata> {
  const { ruleId } = readApplyValues(await searchParams);
  return titled(applyTitle(await loadRule(ruleId)));
}

/** The preview reports the problem (e.g. "Rule not found"); the heading just goes without. */
function ignoreServiceError(error: unknown): null {
  if (error instanceof ServiceError) return null;
  throw error;
}

async function loadPreview(
  values: ApplyValues,
): Promise<{ preview: ApplyRulesPreview | null; error: string | null }> {
  try {
    return {
      preview: await previewApplyRules(await getServiceContext(), applyInputOf(values)),
      error: null,
    };
  } catch (error: unknown) {
    if (error instanceof ServiceError) return { preview: null, error: error.message };
    throw error;
  }
}

/**
 * Apply Rules to existing Transactions: pick the Transactions, see what would change (old →
 * new, per field), then commit it as one History Batch.
 */
export default async function ApplyRulesPage({ searchParams }: ApplyPageProps) {
  const values = readApplyValues(await searchParams);
  const ctx = await getServiceContext();
  const [accounts, rule, fmt, { preview, error }] = await Promise.all([
    listAccounts(ctx),
    loadRule(values.ruleId),
    getFormatter(),
    loadPreview(values),
  ]);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={applyTitle(rule)} />

      <form
        method="get"
        aria-label="Choose Transactions"
        className="flex flex-wrap items-end gap-3"
      >
        {values.ruleId && <input type="hidden" name="ruleId" value={values.ruleId} />}
        <ChoiceField
          label="Account"
          name="accountId"
          defaultValue={values.accountId}
          options={[
            { value: '', label: 'All Accounts' },
            ...accounts.map((account) => ({
              value: account.id,
              label: `${account.bankName} · ${account.name}`,
            })),
          ]}
        />
        <DateInputField label="From" name="from" defaultValue={values.from} />
        <DateInputField label="To" name="to" defaultValue={values.to} />
        <TextField label="Text" name="text" defaultValue={values.text} />
        <label className={`${CHECK_LABEL_CLASS} py-1`}>
          <Checkbox
            name="unclassified"
            value="true"
            defaultChecked={values.unclassified === 'true'}
          />
          Only Unclassified
        </label>
        <Button type="submit" variant="secondary">
          Preview
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
      {preview && (
        <PreviewSection
          preview={preview}
          fmt={fmt}
          apply={applyRulesAction.bind(null, applyInputOf(values))}
        />
      )}
      <p className="text-xs text-muted">
        {rule
          ? 'Runs this Rule (even when disabled) on existing Transactions.'
          : 'Runs every enabled Rule, in order, on existing Transactions.'}
      </p>
    </section>
  );
}

interface PreviewSectionProps {
  preview: ApplyRulesPreview;
  fmt: Formatter;
  apply: Parameters<typeof ApplyForm>[0]['action'];
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function PreviewSection({ preview, fmt, apply }: PreviewSectionProps) {
  const { examined, changedCount, fieldCounts, skippedTransfers, changes } = preview;
  const perField = (Object.keys(FIELD_LABELS) as RuleFieldChange['field'][])
    .filter((field) => fieldCounts[field] > 0)
    .map((field) => `${FIELD_LABELS[field]} on ${fieldCounts[field]}`);

  return (
    <section aria-label="Preview" className="flex flex-col gap-3">
      <p className="text-sm">
        {changedCount === 0
          ? `Nothing to change in ${plural(examined, 'Transaction')}.`
          : `${changedCount} of ${plural(examined, 'Transaction')} would change: ${perField.join(', ')}.`}
        {skippedTransfers > 0 &&
          ` ${plural(skippedTransfers, 'Transaction')} in a Transfer left alone.`}
      </p>
      <p className="text-sm text-muted">
        Fields edited by hand and Transactions in a Transfer are never changed.
      </p>
      <ApplyForm action={apply} count={changedCount} />
      {changes.length > 0 && (
        <>
          {changedCount > changes.length && (
            <p className="text-sm text-muted">
              Showing the first {MAX_PREVIEW_ROWS}; applying changes all {changedCount}.
            </p>
          )}
          <DataTable
            label="Changes"
            empty="Nothing to change."
            head={
              <>
                <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
                <th className={DATA_HEAD_CLASS}>Transaction</th>
                <th className={DATA_HEAD_CLASS}>Changes</th>
                <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
              </>
            }
          >
            {changes.map((change) => (
              <tr key={change.transactionId} className={DATA_LINK_ROW_CLASS}>
                <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>
                  {fmt.date(change.bookingDate)}
                </td>
                <td className={DATA_CELL_CLASS}>
                  <Link
                    href={`/transactions/${change.transactionId}`}
                    className={`font-medium break-words ${DATA_ROW_LINK_CLASS} ${ROW_LINK_IN_GROUP_CLASS}`}
                  >
                    {change.rawDescription || '(no description)'}
                  </Link>
                  <div className="text-xs text-muted">
                    <span className="tabular-nums sm:hidden">
                      {fmt.date(change.bookingDate)} ·{' '}
                    </span>
                    {change.accountName}
                  </div>
                </td>
                <td className={DATA_CELL_CLASS}>
                  <ul>
                    {change.fields.map((field) => (
                      <li key={field.field}>
                        {FIELD_LABELS[field.field]}: {field.before ?? '—'} → {field.after ?? '—'}{' '}
                        <span className="text-xs text-muted">({field.ruleName})</span>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className={`${DATA_NUMBER_CLASS} font-medium`}>
                  <TransactionAmount
                    minor={change.amountMinor}
                    currency={change.currency}
                    fmt={fmt}
                  />
                </td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
    </section>
  );
}
