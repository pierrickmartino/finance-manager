import { manageSectionHref, statementLedgerHref } from '@/lib/accounts/links';
import { periodDates } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { plural } from '@/lib/reporting/drill-summary';
import { searchValues, transactionsHref } from '@/lib/transactions/links';
import type { ProblemAccount, TaxProblem } from '@/server/services/tax';
import { TAX_FX_RATE_NAMES } from './fx-rates';
import { taxFxRatesHref } from './links';

/** A problem of the Tax year, as every view of the Tax file words it. */
export interface TaxProblemDescription {
  /** A whole sentence, which stands without its link where none can be followed. */
  text: string;
  /** Where it is fixed. */
  fix: { label: string; href: string };
}

/** Each kind's words and link; a kind without a case does not compile. */
export function describeTaxProblem(problem: TaxProblem, fmt: Formatter): TaxProblemDescription {
  switch (problem.kind) {
    case 'mismatch':
      return {
        text: mismatchText(problem, fmt),
        fix: {
          label: 'See the Ledger',
          href: statementLedgerHref(problem.account.id, problem.date, problem.source),
        },
      };
    case 'gap': {
      const { account, from, to } = problem;
      return {
        text: `${named(account)} has a Gap: no Import covers ${periodDates({ from, to }, fmt.date)}.`,
        fix: importFix(account),
      };
    }
    case 'never_imported':
      return {
        text: `${named(problem.account)} has no Import yet.`,
        fix: importFix(problem.account),
      };
    case 'not_covered':
      return {
        text: `${named(problem.account)} has no Import for this Tax year: its data starts ${fmt.date(problem.dataStart)}.`,
        fix: importsFix(problem.account),
      };
    case 'ends_early':
    case 'stale':
      return { text: dataEndText(problem, fmt), fix: importFix(problem.account) };
    case 'unclassified': {
      const { count, from, to } = problem;
      return {
        text: `${plural(count, 'Transaction')} ${count === 1 ? 'is' : 'are'} Unclassified.`,
        fix: {
          label: count === 1 ? 'Classify it' : 'Classify them',
          href: transactionsHref(searchValues({ from, to, unclassified: 'true' })),
        },
      };
    }
    case 'missing_tax_fx_rate': {
      const { year, currency, missing } = problem;
      const rates = missing.map((kind) => `no ${TAX_FX_RATE_NAMES[kind]}`).join(' and ');
      return {
        text: `${currency} has ${rates}: the app’s FX rate of each amount’s own date is used instead.`,
        fix: {
          label: missing.length === 1 ? 'Enter the rate' : 'Enter the rates',
          href: taxFxRatesHref(year),
        },
      };
    }
  }
}

type ProblemOf<Kind extends TaxProblem['kind']> = Extract<TaxProblem, { kind: Kind }>;

const named = ({ name, isArchived }: ProblemAccount): string =>
  isArchived ? `${name} (archived)` : name;

const importsFix = ({ id }: ProblemAccount): TaxProblemDescription['fix'] => ({
  label: 'See its Imports',
  href: manageSectionHref(id, 'imports'),
});

/** An archived Account has no Import form: its Imports are the nearest place. */
const importFix = (account: ProblemAccount): TaxProblemDescription['fix'] =>
  account.isArchived
    ? importsFix(account)
    : { label: 'Import a file', href: manageSectionHref(account.id, 'import-file') };

function mismatchText(problem: ProblemOf<'mismatch'>, fmt: Formatter): string {
  const { account, date, differenceMinor, count } = problem;
  const by = fmt.amount(Math.abs(differenceMinor), { currency: account.currency });
  const difference = `its balance is ${by} ${differenceMinor > 0 ? 'higher' : 'lower'}.`;
  return count === 1
    ? `${named(account)} does not match its Statement balance: on ${fmt.date(date)} ${difference}`
    : `${named(account)} does not match ${count} Statement balances: on ${fmt.date(date)}, the latest, ${difference}`;
}

function dataEndText(problem: ProblemOf<'ends_early' | 'stale'>, fmt: Formatter): string {
  const { kind, account, dataEnd } = problem;
  if (dataEnd === null) return `${named(account)} has no data: its Imports cover no day.`;
  const ends = `its data ends ${fmt.date(dataEnd)}`;
  return kind === 'stale'
    ? `${named(account)} is Stale: ${ends}.`
    : `${named(account)} is not complete: ${ends}, before the end of the year.`;
}
