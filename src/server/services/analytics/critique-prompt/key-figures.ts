import { dayInWords, periodDates } from '@/lib/analytics/period';
import type { AnalyticsView } from '..';
import { addDays } from '../../fx/dates';
import { periodOf } from '../../reporting/periods';
import { comparisonPeriod } from '../comparison-period';
import { KEY_FIGURES, type KeyFigure, type KeyFigureId } from '../key-figures';
import type { AnalyticsReading } from '../reading';
import type { KeyFigureChange } from '../key-figure-change';
import { changeInWords, chf, readingInWords } from './format';

/**
 * The Critique prompt's Key figures: Net worth today, then Net cash flow over the page's Period,
 * each with its change as the Card shows it, on its own line under the figure. Each change states
 * its own basis, as they differ: Net worth's is its value at the end of the previous Interval, Net
 * cash flow's the Comparison period, whose dates are worked out from the reading as the Card's
 * change was (`comparisonPeriod`), so no figure is read twice.
 */

function figure(figures: readonly KeyFigure[], id: KeyFigureId): KeyFigure {
  const found = figures.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`The Key figures have no ${id}`);
  return found;
}

/** Net worth's change over the Period, when the data reaches back to its start. */
const periodChangeLines = (change: KeyFigureChange | null, from: string): string[] =>
  change
    ? [`  Change since the Period's start, ${dayInWords(from, true)}: ${changeInWords(change)}.`]
    : [];

/**
 * Net worth over the Period, then against its value at the end of the previous Interval, the day
 * before it began.
 */
function netWorthLines(
  { value, periodChange, change }: KeyFigure,
  { from, to, grain }: AnalyticsReading,
): string[] {
  const end = addDays(periodOf(to, grain).from, -1);
  const compared = change
    ? `Change since ${dayInWords(end, true)}, the end of the previous Interval: ${changeInWords(change)}.`
    : 'Not compared: no earlier balance.';
  return [
    `- Net worth today: ${chf(value)}.`,
    ...periodChangeLines(periodChange, from),
    `  ${compared}`,
  ];
}

/** Net cash flow against the Comparison period, or why it is not compared. */
function netCashFlowLines({ value, change, changeNote }: KeyFigure, reading: AnalyticsReading) {
  const compared = change
    ? [
        `Comparison period: ${periodDates(comparisonPeriod(reading.period, reading))}.`,
        `Change vs the Comparison period: ${changeInWords(change)}.`,
      ]
    : [`${changeNote ?? 'Not compared'}.`];
  return [
    `- Net cash flow over the Period: ${chf(value)}.`,
    ...compared.map((line) => `  ${line}`),
  ];
}

export async function keyFiguresSection({ reading, sections }: AnalyticsView): Promise<string> {
  const { figures } = await sections.keyFigures;
  return [
    `## ${KEY_FIGURES}`,
    '',
    `Period: ${readingInWords(reading)}.`,
    '',
    ...netWorthLines(figure(figures, 'netWorth'), reading),
    ...netCashFlowLines(figure(figures, 'netCashFlow'), reading),
  ].join('\n');
}
