import { periodDates } from '@/lib/analytics/period';
import type { AnalyticsView } from '..';
import { comparisonPeriod } from '../comparison-period';
import { KEY_FIGURES, type KeyFigure, type KeyFigureId } from '../key-figures';
import { changeInWords, chf, readingInWords } from './words';

/**
 * The Critique prompt's Key figures (spec #411, user stories 15-16): Net worth today, then Net cash
 * flow over the page's Period, each with its change as the Card shows it. The Period and its
 * Comparison period are stated with their dates, the Comparison period worked out from the
 * reading as the Card's change was (`comparisonPeriod`), so no figure is read twice.
 */

function figure(figures: readonly KeyFigure[], id: KeyFigureId): KeyFigure {
  const found = figures.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`The Key figures have no ${id}`);
  return found;
}

/** Net worth against its value at the end of the previous Interval, as its change line says. */
function netWorthLine({ value, change }: KeyFigure): string {
  const compared = change
    ? `Change: ${changeInWords(change)} ${change.label}, the end of the previous Interval.`
    : 'Not compared: no earlier balance.';
  return `- Net worth today: ${chf(value)}. ${compared}`;
}

/** Net cash flow against the Comparison period, or why it is not compared. */
function netCashFlowLine({ value, change, changeNote }: KeyFigure): string {
  const compared = change
    ? `Change: ${changeInWords(change)} vs the Comparison period.`
    : `${changeNote ?? 'Not compared'}.`;
  return `- Net cash flow over the Period: ${chf(value)}. ${compared}`;
}

export async function keyFiguresSection({ reading, sections }: AnalyticsView): Promise<string> {
  const { figures } = await sections.keyFigures;
  const comparison = comparisonPeriod(reading.period, { from: reading.from, to: reading.to });
  return [
    `## ${KEY_FIGURES}`,
    '',
    `Period: ${readingInWords(reading)}.`,
    `Comparison period: ${periodDates(comparison)}.`,
    '',
    netWorthLine(figure(figures, 'netWorth')),
    netCashFlowLine(figure(figures, 'netCashFlow')),
  ].join('\n');
}
