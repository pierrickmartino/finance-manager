/**
 * What is incomplete in a Tax year's data: the Completeness check's rules (GLOSSARY) read for the
 * year instead of today, archived Accounts included. These are not Attention items.
 *
 * A new kind is a member of `TaxProblem`, a place in `KIND_ORDER` and its reader in
 * `findTaxProblems`; its words and link go in `src/lib/tax/problems.ts`. Without either it does not
 * compile.
 */

import type { TaxFxRateKind } from '@/lib/tax/fx-rates';
import type { TaxYearDates } from '@/lib/tax/year';
import type { Account } from '../accounts';
import { isStale } from '../completeness';
import {
  dataEndOf,
  dataStartOf,
  loadCoverageOf,
  type ImportCoverage,
} from '../completeness/coverage';
import { findGaps } from '../completeness/gaps';
import type { ServiceContext } from '../context';
import { UNCLASSIFIED_CONDITION } from '../transactions/query';
import type { AccountInYear, AccountsAndStatements, StatementCheck } from './accounts-in-year';

/** The Account a problem is about, as its line names and links it. */
export interface ProblemAccount extends Pick<Account, 'id' | 'name' | 'currency'> {
  /** An archived Account takes no more Imports. */
  isArchived: boolean;
}

/** The computed balance differs from Statement balances dated in the year: the latest such one. */
export interface TaxMismatchProblem extends Pick<
  StatementCheck,
  'date' | 'differenceMinor' | 'source'
> {
  kind: 'mismatch';
  account: ProblemAccount;
  /** How many Statement balances of the year differ, this one included. */
  count: number;
}

/** A Gap falling at least partly in the year, from its first to its last day, whole. */
export interface TaxGapProblem {
  kind: 'gap';
  account: ProblemAccount;
  from: string;
  to: string;
}

/** An Account with an Import format and no committed Import. */
export interface TaxNeverImportedProblem {
  kind: 'never_imported';
  account: ProblemAccount;
}

/** An Account open in the year whose Imports all start after its last day: none covers any of it. */
export interface TaxNotCoveredProblem {
  kind: 'not_covered';
  account: ProblemAccount;
  /** The first day its Imports cover. */
  dataStart: string;
}

/**
 * The Account's Imports stop too soon: before the last day of a complete year (`ends_early`), or
 * long enough ago to be Stale in the current one (`stale`).
 */
export interface TaxDataEndProblem {
  kind: 'ends_early' | 'stale';
  account: ProblemAccount;
  /** Null when the Imports cover no day. */
  dataEnd: string | null;
}

/** Unclassified Transactions booked in the year, over every Account. */
export interface TaxUnclassifiedProblem {
  kind: 'unclassified';
  count: number;
  /** The days counted: the year's, up to the last one read. */
  from: string;
  to: string;
}

/** A foreign Currency of the year with a Tax FX rate to enter: the FX rate was used for want of it. */
export interface TaxMissingRateProblem {
  kind: 'missing_tax_fx_rate';
  year: number;
  currency: string;
  /** The rates that something in the year takes, and has not. */
  missing: TaxFxRateKind[];
}

export type TaxProblem =
  | TaxMismatchProblem
  | TaxGapProblem
  | TaxNeverImportedProblem
  | TaxNotCoveredProblem
  | TaxDataEndProblem
  | TaxUnclassifiedProblem
  | TaxMissingRateProblem;
export type TaxProblemKind = TaxProblem['kind'];

/** The order of the list, worst first, as the Completeness check ranks its own problems. */
const KIND_ORDER = {
  mismatch: 0,
  gap: 1,
  never_imported: 2,
  not_covered: 2,
  ends_early: 3,
  stale: 3,
  unclassified: 4,
  missing_tax_fx_rate: 5,
} as const satisfies Record<TaxProblemKind, number>;

/** Every problem of the Tax year, by kind, then in the order of the Accounts list. */
export async function findTaxProblems(
  ctx: ServiceContext,
  dates: TaxYearDates,
  { accountsInYear, statements }: AccountsAndStatements,
  missingRates: readonly TaxMissingRateProblem[],
): Promise<TaxProblem[]> {
  const accounts = accountsInYear.map(({ account }) => account);
  const [importProblems, unclassified] = await Promise.all([
    findImportProblems(ctx, dates, accountsInYear),
    findUnclassified(ctx, dates),
  ]);
  const problems = [
    ...findMismatches(accounts, statements),
    ...importProblems,
    ...unclassified,
    ...missingRates,
  ];
  return problems.toSorted((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

function findMismatches(
  accounts: readonly Account[],
  statements: readonly StatementCheck[],
): TaxMismatchProblem[] {
  const byAccount = Map.groupBy(statements, ({ accountId }) => accountId);
  return accounts.flatMap((account) => {
    // Before its opening date the Account has no balance to compare.
    const differing = (byAccount.get(account.id) ?? []).filter(
      ({ date, differenceMinor }) =>
        differenceMinor !== 0 && (account.openingDate === null || date >= account.openingDate),
    );
    const latest = differing.at(-1);
    if (!latest) return [];
    const { date, differenceMinor, source } = latest;
    return [
      {
        kind: 'mismatch',
        account: problemAccount(account),
        date,
        differenceMinor,
        source,
        count: differing.length,
      },
    ];
  });
}

/** The Gaps, data starts and data ends of the Accounts with an Import format, the only ones expected to have any. */
async function findImportProblems(
  ctx: ServiceContext,
  dates: TaxYearDates,
  accountsInYear: readonly AccountInYear[],
): Promise<TaxProblem[]> {
  const imported = accountsInYear.filter(({ account }) => account.importFormat !== null);
  const coverage = await loadCoverageOf(
    ctx.db,
    imported.map(({ account }) => account.id),
  );
  const coverageById = Map.groupBy(coverage, ({ accountId }) => accountId);
  const gapsById = await findGaps(ctx.db, coverageById);
  return imported.flatMap((row): TaxProblem[] => {
    const account = problemAccount(row.account);
    const imports = coverageById.get(account.id);
    // Archived with nothing left on the last day read, it was closed: no more data is to come.
    const isClosed = account.isArchived && row.balanceMinor === 0;
    // Nor is any expected of a Dormant one: its last known balance stands.
    const isDataExpected = !isClosed && !row.account.isDormant;
    if (!imports) return isDataExpected ? [{ kind: 'never_imported', account }] : [];
    const gaps = (gapsById.get(account.id) ?? [])
      .filter(({ from, to }) => from <= dates.to && to >= dates.from)
      .map((gap): TaxGapProblem => ({ kind: 'gap', account, ...gap }));
    if (isClosed) return gaps;
    return [...gaps, ...dataSpanProblems(account, imports, dates, isDataExpected)];
  });
}

/** Whether the Imports reach the year, then its last day; a start late within it is no problem. */
function dataSpanProblems(
  account: ProblemAccount,
  imports: readonly ImportCoverage[],
  dates: TaxYearDates,
  isDataExpected: boolean,
): TaxProblem[] {
  const dataStart = dataStartOf(imports);
  if (dataStart !== null && dataStart > dates.to) {
    return [{ kind: 'not_covered', account, dataStart }];
  }
  return isDataExpected ? dataEndProblems(account, dataEndOf(imports), dates) : [];
}

/** In the current year the last day read is today, so the Completeness check's own rule applies. */
function dataEndProblems(
  account: ProblemAccount,
  dataEnd: string | null,
  { to, isToDate }: TaxYearDates,
): TaxDataEndProblem[] {
  if (isToDate) return isStale(dataEnd, to) ? [{ kind: 'stale', account, dataEnd }] : [];
  return dataEnd === null || dataEnd < to ? [{ kind: 'ends_early', account, dataEnd }] : [];
}

async function findUnclassified(
  ctx: ServiceContext,
  { from, to }: TaxYearDates,
): Promise<TaxUnclassifiedProblem[]> {
  const result = await ctx.db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM "transaction" t
     WHERE t.booking_date BETWEEN $1 AND $2 AND ${UNCLASSIFIED_CONDITION}`,
    [from, to],
  );
  const count = result.rows[0]!.count;
  return count === 0 ? [] : [{ kind: 'unclassified', count, from, to }];
}

const problemAccount = ({ id, name, currency, archivedAt }: Account): ProblemAccount => ({
  id,
  name,
  currency,
  isArchived: archivedAt !== null,
});
