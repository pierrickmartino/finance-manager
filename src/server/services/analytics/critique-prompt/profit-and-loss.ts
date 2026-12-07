import { periodDates } from '@/lib/analytics/period';
import type { AnalyticsView } from '..';
import { comparisonPeriod } from '../comparison-period';
import { PROFIT_AND_LOSS, type ProfitAndLossRow } from '../profit-and-loss';
import type { AnalyticsReading } from '../reading';
import { changeInWords, chf, readingInWords } from './words';

/**
 * The Critique prompt's Profit and loss (spec #411, user story 17; ticket #413): the statement's
 * totals as the page shows them, from Income down to Net cash flow, Expense positive, over the
 * section's reading: the page's Period, or its Card Period when pinned, named as such. Beside each
 * row, when the Account data reaches back that far, its amount over the Comparison period and its
 * change; otherwise the page's note on why nothing is compared.
 */

/** The reading's line: the page's Period, or the Card Period the section is pinned to. */
function periodLine(reading: AnalyticsReading, isPinned: boolean): string {
  return isPinned
    ? `Card Period: ${readingInWords(reading)}. This section is pinned to it; the others follow the page's Period.`
    : `Period: ${readingInWords(reading)}.`;
}

/** A Markdown table row of cells, an empty one as a single space. */
const tableRow = (cells: readonly string[]): string =>
  `|${cells.map((cell) => (cell ? ` ${cell} ` : ' ')).join('|')}|`;

/** The statement with each row's Comparison period amount and change. */
function comparedTable(rows: readonly ProfitAndLossRow[]): string[] {
  return [
    tableRow(['', 'Over the Period', 'Over the Comparison period', 'Change']),
    tableRow(['---', '---:', '---:', '---:']),
    ...rows.map(({ label, value, earlier, change }) =>
      tableRow([
        label,
        chf(value),
        earlier === null ? 'n/a' : chf(earlier),
        change ? changeInWords(change) : 'n/a',
      ]),
    ),
  ];
}

/** The statement alone, when nothing is compared. */
function plainTable(rows: readonly ProfitAndLossRow[]): string[] {
  return [
    tableRow(['', 'Over the Period']),
    tableRow(['---', '---:']),
    ...rows.map(({ label, value }) => tableRow([label, chf(value)])),
  ];
}

export async function profitAndLossSection({ sections }: AnalyticsView): Promise<string> {
  const { rows, comparisonNote, reading, isPinned } = await sections.profitAndLoss;
  const isCompared = rows.some((row) => row.change !== null);
  const comparison = isCompared
    ? `Comparison period: ${periodDates(comparisonPeriod(reading.period, { from: reading.from, to: reading.to }))}.`
    : `${comparisonNote ?? 'Not compared'}.`;
  return [
    `## ${PROFIT_AND_LOSS}`,
    '',
    periodLine(reading, isPinned),
    comparison,
    'Expense is shown as a positive amount: what went out, net of refunds.',
    '',
    ...(isCompared ? comparedTable(rows) : plainTable(rows)),
  ].join('\n');
}
