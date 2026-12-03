/**
 * Reporting (spec 99–107): the one query engine every Card uses. A report query definition
 * (`ReportQueryInput`) runs into a rows × columns table of CHF values (`runReportQuery`), and
 * any cell drills down to its Transactions (`listCellTransactions`).
 */
export { runReportQuery, type ReportTable } from './engine';
export {
  ends,
  isExcept,
  isThrough,
  keptBy,
  listCellTransactions,
  type AxisExcept,
  type AxisSelector,
  type AxisThrough,
  type CellRef,
  type PeriodSubtotal,
  type CellTransaction,
  type CellTransactionPage,
} from './drill';
export type { ReportHeader } from './headers';
export { netWorthPointDate, runNetWorthPoints, type NetWorthPoint } from './balances';
export type { ReportSource, Visualisation } from './sources';
export {
  AXIS_LABELS,
  isTimeAxis,
  MEASURE_LABELS,
  MEASURES,
  REPORT_AXES,
  TIME_AXES,
  type DateRange,
  type Measure,
  type ReportAxis,
  type ReportFilters,
  type TimeAxis,
  type ReportQuery,
  type ReportQueryInput,
} from './query';
