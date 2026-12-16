import { periodDates } from '@/lib/analytics/period';
import type { AnalyticsView } from '..';
import { comparisonPeriod } from '../comparison-period';
import {
  PROFIT_AND_LOSS,
  type AnalyticsProfitAndLoss,
  type ProfitAndLossRow,
} from '../profit-and-loss';
import type { AnalyticsReading } from '../reading';
import { changeInWords, chf, readingInWords } from './format';

/**
 * The Critique prompt's Profit and loss: the statement's
 * totals as the page shows them, from Income down to Net cash flow, Expense positive, then the
 * bridge to the change in Net worth (the FX effect, the Valuation effect and Other balance changes when shown), over the section's reading: the page's Period, or its Card Period when pinned, named as
 * such. Beside each row, when the data reaches back that far, its amount over the Comparison
 * period and its change; otherwise the page's note on why it is not compared.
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

/**
 * The lines on what is compared: the Comparison period's dates when any row is, and the page's
 * note on why the flows are not when they aren't. The bridge's balance rows compare on the Account
 * data alone (spec #421), so the flows can show n/a beside a compared change in Net worth.
 */
function comparisonLines({
  rows,
  comparisonNote,
  reading,
}: Pick<AnalyticsProfitAndLoss, 'rows' | 'comparisonNote'> & {
  reading: AnalyticsReading;
}): string[] {
  const note = comparisonNote ?? 'Not compared';
  if (!rows.some((row) => row.change !== null)) return [`${note}.`];
  const dates = periodDates(
    comparisonPeriod(reading.period, { from: reading.from, to: reading.to }),
  );
  const areFlowsCompared = rows.every((row) => row.kind !== 'flow' || row.change !== null);
  return [
    `Comparison period: ${dates}.`,
    ...(areFlowsCompared ? [] : [`${note}, so the rows down to Net cash flow show n/a.`]),
  ];
}

export async function profitAndLossSection({ sections }: AnalyticsView): Promise<string> {
  const { rows, comparisonNote, reading, isPinned } = await sections.profitAndLoss;
  const isCompared = rows.some((row) => row.change !== null);
  return [
    `## ${PROFIT_AND_LOSS}`,
    '',
    periodLine(reading, isPinned),
    ...comparisonLines({ rows, comparisonNote, reading }),
    'Expense is shown as a positive amount: what went out, net of refunds.',
    '',
    ...(isCompared ? comparedTable(rows) : plainTable(rows)),
  ].join('\n');
}
