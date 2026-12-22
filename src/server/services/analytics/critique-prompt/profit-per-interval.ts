import type { IntervalFact } from '@/lib/reporting/interval-facts';
import type { Heatmap } from '@/lib/reporting/heatmap';
import type { AnalyticsView } from '..';
import { PROFIT_PER_INTERVAL, type ProfitPerIntervalRow } from '../profit-per-interval';
import { chf, readingInWords } from './format';

/**
 * The Critique prompt's per-Interval figures: the Profit per interval Card as a Markdown table of
 * Income, Expense, Profit and Net cash flow, one row per Interval of its reading, then Profit's best, weakest and average complete Interval, as the
 * Card states them under its heatmap (`intervalFacts`). A partial Interval keeps the Card's mark
 * ("(partial)" when cut short by the Period's start, "to date" while running), so it is never
 * over-read. Pinned, the Card is read over its Card Period and labelled so. Income vs. expense day
 * by day is left out: the per-Interval figures carry the trend.
 */

/** The table's columns: the Card's rows the prompt reads, in the Card's order and names. */
const COLUMNS: readonly { key: ProfitPerIntervalRow; label: string }[] = [
  { key: 'income', label: 'Income' },
  { key: 'expense', label: 'Expense' },
  { key: 'profit', label: 'Profit' },
  { key: 'netCashFlow', label: 'Net cash flow' },
];

/**
 * One Interval per row, amounts signed as booked, as the Card's heatmap holds them (Expense
 * negative, unlike the Profit and loss section); an Interval with nothing booked reads CHF 0.
 */
function table({ columns, rows }: Heatmap): string[] {
  const valuesOf = (key: ProfitPerIntervalRow) => rows.find((row) => row.key === key)?.cells ?? [];
  const cells = COLUMNS.map(({ key }) => valuesOf(key));
  return [
    `| Interval | ${COLUMNS.map(({ label }) => label).join(' | ')} |`,
    `| --- |${' ---: |'.repeat(COLUMNS.length)}`,
    ...columns.map(
      (column, c) =>
        `| ${column.fullLabel} | ${cells.map((row) => chf(row[c]?.value ?? 0)).join(' | ')} |`,
    ),
  ];
}

/**
 * Profit's best and weakest complete Interval, each with its amount, then their average: the
 * last of `intervalFacts`, and the only one when a single Interval is complete.
 */
function factLines(facts: readonly IntervalFact[]): string[] {
  const average = facts.at(-1);
  if (!average) return ['No complete Interval yet: Profit has no best, weakest or average.'];
  return [
    'Profit across the complete Intervals:',
    ...facts
      .slice(0, -1)
      .map(
        ({ label, value, leftOut }) =>
          `- ${label} (${chf(value)}${leftOut === 0 ? '' : `, leaving out ${chf(leftOut)} still Unclassified`}).`,
      ),
    `- ${average.label}: ${chf(average.value)}.`,
  ];
}

export async function profitPerIntervalSection({ sections }: AnalyticsView): Promise<string> {
  const { reading, isPinned, heatmap, facts } = await sections.profitPerInterval;
  const over = isPinned ? 'Card Period (pinned on this Card)' : 'Period';
  return [
    `## ${PROFIT_PER_INTERVAL}`,
    '',
    `${over}: ${readingInWords(reading)}.`,
    'Amounts are signed as booked: Income positive, Expense negative.',
    '',
    ...table(heatmap),
    '',
    ...factLines(facts),
  ].join('\n');
}
