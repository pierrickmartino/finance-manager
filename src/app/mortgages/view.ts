import { DEFAULT_PERIOD, isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import { MORTGAGES_PATH, mortgagePath } from '@/lib/mortgages/links';
import { plural } from '@/lib/reporting/drill-summary';
import type { MortgageFigure, TrancheSummary } from '@/server/services/mortgages';

const MONTHS_PER_YEAR = 12;

export { MORTGAGES_PATH, mortgagePath };

/** A Mortgage page's search parameters, as Next gives them. */
export type MortgageParams = Readonly<Record<string, string | string[] | undefined>>;

/** The Period the Mortgage page opens on: Last 12 months, as Analytics. */
export const DEFAULT_MORTGAGE_PERIOD: PeriodPreset = DEFAULT_PERIOD.preset;

/** The page's own Period (`?period=`): a missing, unknown or repeated one reads as the default. */
export function mortgagePeriodOf({ period }: MortgageParams): PeriodPreset {
  return isPeriodPreset(period) ? period : DEFAULT_MORTGAGE_PERIOD;
}

/** `?period=` for this Period, empty for the default, which stays out of the URL. */
function periodParams(period: PeriodPreset | undefined): [string, string][] {
  return period && period !== DEFAULT_MORTGAGE_PERIOD ? [['period', period]] : [];
}

function withSearch(path: string, params: [string, string][]): string {
  const search = new URLSearchParams(params).toString();
  return search ? `${path}?${search}` : path;
}

/** The Mortgage page, read over `period` (Last 12 months when absent). */
export const mortgagePeriodHref = (id: string, period?: PeriodPreset): string =>
  withSearch(mortgagePath(id), periodParams(period));

/** The figures of the Mortgage page that open a Drill-down (the service's `MORTGAGE_FIGURES`). */
const DRILL_FIGURES = [
  'principalRepayments',
  'indirectAmortisation',
  'mortgageInterest',
] as const satisfies readonly MortgageFigure[];

const isDrillFigure = (value: unknown): value is MortgageFigure =>
  (DRILL_FIGURES as readonly unknown[]).includes(value);

/**
 * One figure of the Mortgage page to drill into: a Tranche's, a Pledged 3a's, or the Mortgage's
 * without either.
 */
export interface MortgageDrillRef {
  period: PeriodPreset;
  figure: MortgageFigure;
  trancheId?: string;
  pledgedId?: string;
}

/** The Drill-down of a figure of the Mortgage page over its Period. */
export function mortgageDrillHref(
  id: string,
  { period, figure, trancheId, pledgedId }: MortgageDrillRef,
): string {
  const params: [string, string][] = [
    ['figure', figure],
    ...(trancheId ? [['tranche', trancheId] as [string, string]] : []),
    ...(pledgedId ? [['pledged', pledgedId] as [string, string]] : []),
    ...periodParams(period),
  ];
  return withSearch(`${mortgagePath(id)}/drill`, params);
}

/** The figure a Drill-down's URL names, or null when it names none known. */
export function mortgageDrillOf(params: MortgageParams): MortgageDrillRef | null {
  const { figure, tranche, pledged } = params;
  if (!isDrillFigure(figure)) return null;
  const period = mortgagePeriodOf(params);
  return {
    period,
    figure,
    ...(typeof tranche === 'string' && { trancheId: tranche }),
    ...(typeof pledged === 'string' && { pledgedId: pledged }),
  };
}

/**
 * A Tranche's time left on `date` until its Maturity date: years and months, "Under a month" in
 * its last month, "Matured" from its Maturity date on.
 */
export function timeLeftLabel(
  tranche: Pick<TrancheSummary, 'maturityDate' | 'monthsLeft'>,
  date: string,
): string {
  const { maturityDate, monthsLeft } = tranche;
  if (maturityDate === null || monthsLeft === null) return 'No Maturity date';
  if (maturityDate <= date) return 'Matured';
  if (monthsLeft === 0) return 'Under a month';
  const years = Math.floor(monthsLeft / MONTHS_PER_YEAR);
  const months = monthsLeft % MONTHS_PER_YEAR;
  const parts = [years > 0 && plural(years, 'year'), months > 0 && plural(months, 'month')];
  return parts.filter(Boolean).join(' ');
}

/** What the page says once a Tranche is added: named after its loan Account, when known. */
export function trancheAddedMessage(accountName: string | undefined): string {
  const name = accountName?.trim();
  return name ? `Tranche ${name} added.` : 'Tranche added.';
}
