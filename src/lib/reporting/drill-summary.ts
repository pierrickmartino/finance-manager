import { formatSignedPercent } from '@/lib/format';
import type { CellTransactionPage } from '@/server/services/reporting/drill';
import { MONEY_DIRECTION_LABELS, UNCLASSIFIED_LABEL } from '@/lib/reporting/axes';
import type { ReportQuery } from '@/server/services/reporting/query';
import { BASE_CURRENCY } from '@/lib/currency';
import { divideRounded } from './average';
import { includesCapital } from './capital';
import { changeOverAverage } from './overview';
import { queryFilterLists, type FilterChoices } from './query-filters';

/**
 * What a Drill-down says above its Transactions (GLOSSARY: Drill-down): the number clicked,
 * with its working, and the filters it was counted under.
 */

/** The parts of a Drill-down its headline is worked out from. */
export type DrillNumber = Pick<
  CellTransactionPage,
  'measure' | 'averagePer' | 'value' | 'periodCount' | 'total' | 'sumChfMinor'
>;

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/** "1 Transaction", "14 Transactions". */
export const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * What a figure in the Base currency leaves out for want of an FX rate, and why, wherever a
 * figure does: "3 Transactions left out: no FX rate yet to convert them to CHF."
 */
export const leftOutForFx = (
  count: number,
  counted: 'Transaction' | 'Account' | 'amount',
): string =>
  `${plural(count, counted)} left out: no FX rate yet to convert ${count === 1 ? 'it' : 'them'} to ${BASE_CURRENCY}.`;

/**
 * The number clicked, worked out from the Transactions listed: "14 Transactions, total CHF
 * 1,240" for a sum, "14 Transactions" for a count, "CHF 3,600 ÷ 12 months = CHF 300 / month"
 * for an average.
 */
export function drillHeadline(number: DrillNumber, formatChf: (minor: number) => string): string {
  const { measure, value, total, sumChfMinor } = number;
  if (total === 0 || value === null) return 'No Transactions';
  if (measure === 'count') return plural(total, 'Transaction');
  if (measure === 'sum') return `${plural(total, 'Transaction')}, total ${formatChf(value)}`;
  const period = number.averagePer;
  return `${formatChf(sumChfMinor ?? 0)} ÷ ${plural(number.periodCount, period)} = ${formatChf(value)} / ${period}`;
}

/** One period's subtotal, labelled. */
export interface LabelledSubtotal {
  label: string;
  sumChfMinor: number;
}

/** A change as the insight rounds it, signed: "+12%", "−60%", "0%". */
function signedPercent(change: number): string {
  // Signed as rounded, so a change that rounds to 0% carries no sign.
  const points = Math.round(Math.abs(change) * 100);
  return formatSignedPercent(Math.sign(change) * points, (magnitude) => `${magnitude}%`, '−');
}

/**
 * A change worked out from the periods' subtotals, newest first: the newest against the one
 * before ("March CHF 1,240 · February CHF 1,107 → +12%"), or against the average of all the
 * ones before when there are more. Spending (no period above zero) is stated as positive
 * amounts, as the insight speaks of it; the change is the same either way. Null without a
 * period to compare with.
 */
export function changeWorking(
  periods: LabelledSubtotal[],
  formatChf: (minor: number) => string,
): string | null {
  const isSpending = periods.every((period) => period.sumChfMinor <= 0);
  const shown = isSpending
    ? periods.map((period) => ({ ...period, sumChfMinor: Math.abs(period.sumChfMinor) }))
    : periods;
  const [latest, ...before] = shown;
  if (!latest || before.length === 0) return null;
  const sums = before.map((period) => period.sumChfMinor);
  const parts = shown.map((period) => `${period.label} ${formatChf(period.sumChfMinor)}`);
  const average =
    before.length > 1 ? [`average before ${formatChf(divideRounded(sum(sums), sums.length))}`] : [];
  const change = signedPercent(changeOverAverage(latest.sumChfMinor, sums));
  return `${[...parts, ...average].join(' · ')} → ${change}`;
}

/** The days a fixed range leaves out inside it, in words (", except 21.04 to 30.04"); else none. */
function exceptWords(query: ReportQuery, formatDate: (iso: string) => string): string {
  const range = query.dateRange;
  if (range.kind !== 'fixed' || !range.except) return '';
  return `, except ${formatDate(range.except.from)} to ${formatDate(range.except.to)}`;
}

/** Unclassified as a filter names it, with the one direction it keeps, if any. */
function unclassifiedName({ filters }: ReportQuery): string {
  const direction = filters.unclassifiedDirection;
  return direction
    ? `${UNCLASSIFIED_LABEL} (${MONEY_DIRECTION_LABELS[direction].toLowerCase()})`
    : UNCLASSIFIED_LABEL;
}

/**
 * A list of names per filter the query sets, Unclassified named last among the Category group
 * types it asks for (alone, it is their only name).
 */
function filterNames(query: ReportQuery, choices: FilterChoices): [string, string[]][] {
  const lists = queryFilterLists(query.filters, choices).map((list): [string, string[]] => {
    const names = list.selected.map((value) => {
      const option = list.options.find((item) => item.value === value);
      if (!option) return 'Unknown';
      return option.group ? `${option.group} › ${option.label}` : option.label;
    });
    const withUnclassified = list.name === 'type' && query.filters.includeUnclassified;
    return [list.label, withUnclassified ? [...names, unclassifiedName(query)] : names];
  });
  return lists.filter(([, names]) => names.length > 0);
}

/**
 * The filters in words: the period, with the days it leaves out inside it, then each filter of
 * the query with the names it selects, money in or out, then what reports always leave out
 * (Capital unless asked for, and Transfers). Dates are said by `formatDate`.
 */
export function drillFilterLine(
  query: ReportQuery,
  choices: FilterChoices,
  period: string,
  formatDate: (iso: string) => string = (iso) => iso,
): string[] {
  const filters = filterNames(query, choices).map(
    ([label, names]) => `${label}: ${names.join(', ')}`,
  );
  const direction = query.filters.direction;
  return [
    `${period}${exceptWords(query, formatDate)}`,
    ...filters,
    ...(direction ? [MONEY_DIRECTION_LABELS[direction]] : []),
    ...(includesCapital(query) ? [] : ['Capital left out']),
    'Transfers left out',
  ];
}
