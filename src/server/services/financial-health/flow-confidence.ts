import { manageSectionHref, statementLedgerHref } from '@/lib/accounts/links';
import { type DateWriter, periodDates } from '@/lib/analytics/period';
import type {
  ConfidenceReason,
  DataConfidence,
  HealthLink,
} from '@/lib/financial-health/indicator';
import { plural } from '@/lib/reporting/drill-summary';
import { searchValues, transactionsHref } from '@/lib/transactions/links';
import { listAccounts } from '../accounts';
import { typeTotal } from '../analytics/by-group-type';
import { flowFigures } from '../analytics/flow-figures';
import type { CompletenessEntry } from '../completeness';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import type { DateSpan } from '../reporting/periods';
import type { ReportQueryInput } from '../reporting/query';
import { COMPLETE, holdingReason } from './confidence';
import type { Naming } from './naming';
import { FLOW_CONFIDENCE } from './thresholds';

/**
 * Data confidence (GLOSSARY) of an indicator read from Transactions: whether something is missing
 * or in doubt over the indicator's own dates. The Accounts' problems are the Completeness check's.
 * 3a and loan Accounts never count, and no Valuation does.
 */

/** What an indicator reads of the Transactions, beside Income, Expense and Unclassified money. */
export interface FlowPart {
  /** Whether it counts Capital too, whose amounts with no FX rate then cast doubt on it. */
  countsCapital?: boolean;
}

/** Data confidence over the dates an indicator reads. */
export type FlowConfidence = (dates: DateSpan, part?: FlowPart) => Promise<DataConfidence>;

/** Where the FX rates are fetched and their status shown. */
export const FX_RATES_LINK: HealthLink = { label: 'See the FX rates', href: '/accounts' };

/** Kinds of Account that never cast doubt on a flow (spec #572). */
const LEFT_OUT_KINDS: readonly string[] = ['3a', 'loan'];

/** What every dates' confidence starts from. */
interface FlowAccounts {
  /** Archived ones included: their Transactions still count. */
  ids: readonly string[];
  /** The Completeness check's, of those Accounts. */
  entries: readonly CompletenessEntry[];
}

async function loadFlowAccounts(
  ctx: ServiceContext,
  completeness: Promise<readonly CompletenessEntry[]>,
): Promise<FlowAccounts> {
  const [accounts, entries] = await Promise.all([listAccounts(ctx), completeness]);
  const ids = accounts.filter(({ kind }) => !LEFT_OUT_KINDS.includes(kind)).map(({ id }) => id);
  return { ids, entries: entries.filter(({ account }) => ids.includes(account.id)) };
}

const overlaps = (a: DateSpan, b: DateSpan): boolean => a.from <= b.to && b.from <= a.to;

/** An Account's problems that touch the dates, any with none, a sentence each; its Gaps make one. */
export function accountReasons(
  { account, dataEnd, problems }: CompletenessEntry,
  dates: DateSpan | null,
  { naming, writeDate }: { naming: Naming; writeDate?: DateWriter },
): ConfidenceReason[] {
  const { id, name } = account;
  const written = (date: string) => periodDates({ from: date, to: date }, writeDate);
  const importFile = { label: 'Import a file', href: manageSectionHref(id, 'import-file') };
  const reason = (said: Parameters<typeof holdingReason>[2]) =>
    holdingReason(naming, { kind: 'Account', id, name }, said);
  const gaps = problems.filter(
    (problem) => problem.kind === 'gap' && (dates === null || overlaps(problem, dates)),
  );
  return problems.flatMap((problem): ConfidenceReason[] => {
    switch (problem.kind) {
      case 'mismatch':
        return [
          reason({
            problem: `does not match its Statement balance of ${written(problem.statementDate)}`,
            link: {
              label: 'See its Ledger',
              href: statementLedgerHref(id, problem.statementDate, 'import'),
            },
          }),
        ];
      case 'gap':
        if (problem !== gaps[0]) return [];
        return [
          reason({
            problem:
              gaps.length === 1
                ? `has a Gap: no Import covers ${periodDates(problem, writeDate)}`
                : `has ${gaps.length} Gaps: some days no Import covers`,
            inGeneral: 'has Gaps',
            link: importFile,
          }),
        ];
      case 'stale':
        return [
          reason({
            problem:
              dataEnd === null
                ? 'is Stale: its Imports cover no day yet'
                : `is Stale: its data ends ${written(dataEnd)}`,
            link: importFile,
          }),
        ];
      case 'never_imported':
        return [reason({ problem: 'has no Import yet', link: importFile })];
    }
  });
}

/** What the Transactions over some dates leave out or in doubt, in CHF minor units. */
interface FlowMoney {
  incomePlusExpenseMinor: number;
  /** Unclassified money in plus out, on the Accounts that count. */
  unclassifiedMinor: number;
  /** The Transactions with no FX rate on those Accounts, Capital's only where it counts. */
  unconvertedCount: number;
}

const NO_MONEY: FlowMoney = {
  incomePlusExpenseMinor: 0,
  unclassifiedMinor: 0,
  unconvertedCount: 0,
};

async function loadFlowMoney(
  ctx: ServiceContext,
  accountIds: readonly string[],
  dates: DateSpan,
  { countsCapital = false }: FlowPart,
): Promise<FlowMoney> {
  // An empty Account filter would keep every Account.
  if (accountIds.length === 0) return NO_MONEY;
  const report = (filters: NonNullable<ReportQueryInput['filters']>) =>
    runReportQuery(ctx, {
      dateRange: { kind: 'fixed', ...dates },
      rows: 'categoryGroupType',
      filters,
    });
  const ids = [...accountIds];
  const [flows, counted, unclassifiedIn] = await Promise.all([
    // Over every Account: the Income and Expense the Profit and loss gives.
    report({ categoryGroupTypes: ['income', 'expense'] }),
    report({
      categoryGroupTypes: ['income', 'expense', ...(countsCapital ? ['capital' as const] : [])],
      includeUnclassified: true,
      accountIds: ids,
    }),
    report({ includeUnclassified: true, direction: 'in', accountIds: ids }),
  ]);
  const { income, expense } = flowFigures(typeTotal(flows, 'income'), typeTotal(flows, 'expense'));
  const moneyIn = typeTotal(unclassifiedIn, null);
  const moneyOut = moneyIn - typeTotal(counted, null);
  return {
    incomePlusExpenseMinor: income + expense,
    unclassifiedMinor: moneyIn + moneyOut,
    unconvertedCount: counted.unconvertedCount,
  };
}

function unconvertedReasons({ unconvertedCount: count }: FlowMoney): ConfidenceReason[] {
  if (count === 0) return [];
  const has = count === 1 ? 'has no FX rate and is' : 'have no FX rate and are';
  return [
    {
      text: `${plural(count, 'Transaction')} ${has} not counted.`,
      about: {
        kind: 'FX rates',
        id: 'transactions',
        name: 'Some Transactions',
        problem: 'have no FX rate and are not counted',
      },
      link: FX_RATES_LINK,
    },
  ];
}

/** Unclassified money: a reason above the threshold, a note up to it, neither with none. */
function unclassifiedFinding(
  { incomePlusExpenseMinor, unclassifiedMinor }: FlowMoney,
  dates: DateSpan,
): { reasons: ConfidenceReason[]; note?: ConfidenceReason } {
  if (unclassifiedMinor === 0) return { reasons: [] };
  const { maxUnclassifiedShare } = FLOW_CONFIDENCE;
  const counts =
    incomePlusExpenseMinor <= 0 ||
    unclassifiedMinor / incomePlusExpenseMinor > maxUnclassifiedShare;
  const finding: ConfidenceReason = {
    text: `Unclassified money is ${counts ? '' : 'not '}above ${maxUnclassifiedShare * 100}% of Income plus Expense`,
    value: { unit: 'chf', amount: unclassifiedMinor },
    link: {
      label: 'Classify it',
      href: transactionsHref(searchValues({ ...dates, unclassified: 'true' })),
    },
  };
  return counts ? { reasons: [finding] } : { reasons: [], note: finding };
}

/**
 * The reader of Data confidence for every flow indicator of one reading. The Accounts are checked
 * once, and each stretch of dates is worked out once however many indicators read it.
 */
export function flowConfidence(
  ctx: ServiceContext,
  completeness: Promise<readonly CompletenessEntry[]>,
  words: { naming: Naming; writeDate?: DateWriter },
): FlowConfidence {
  const accounts = loadFlowAccounts(ctx, completeness);
  const read = async (dates: DateSpan, part: FlowPart): Promise<DataConfidence> => {
    const { ids, entries } = await accounts;
    const money = await loadFlowMoney(ctx, ids, dates, part);
    const unclassified = unclassifiedFinding(money, dates);
    const reasons = [
      ...entries.flatMap((entry) => accountReasons(entry, dates, words)),
      ...unconvertedReasons(money),
      ...unclassified.reasons,
    ];
    return {
      ...COMPLETE,
      ...(reasons.length > 0 && { level: 'partial', reasons }),
      ...(unclassified.note && { note: unclassified.note }),
    };
  };
  const known = new Map<string, Promise<DataConfidence>>();
  return ({ from, to }, { countsCapital = false } = {}) => {
    const key = `${from} ${to} ${countsCapital}`;
    const confidence = known.get(key) ?? read({ from, to }, { countsCapital });
    known.set(key, confidence);
    return confidence;
  };
}
