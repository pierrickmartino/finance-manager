import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { runAccountBalances } from './balances';
import { runReportQuery, type ReportTable } from './engine';
import { reportQueryInput, type ReportQueryInput } from './query';

/** The ways a Card's figures can be drawn. The table is the plain rows × columns. */
export const VISUALISATIONS = ['table', 'line', 'stacked_bar', 'donut', 'number'] as const;
export type Visualisation = (typeof VISUALISATIONS)[number];

/**
 * Where a Card's figures come from: a report query, or the Account balances in CHF (a stock,
 * not a flow, so not an engine query): today, or with a month, quarter or year row axis Net
 * worth over its date range. Of a balances query only that axis and the date range are read.
 */
export const REPORT_SOURCES = ['query', 'account_balances'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];

/** Runs a report from its source: its query, or the Account balances. The query is validated. */
export async function runReport(
  ctx: ServiceContext,
  source: ReportSource,
  query: ReportQueryInput,
): Promise<ReportTable> {
  return source === 'account_balances'
    ? runAccountBalances(ctx, parseInput(reportQueryInput, query))
    : runReportQuery(ctx, query);
}
