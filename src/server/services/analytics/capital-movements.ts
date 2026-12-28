import type {
  CapitalDirection,
  CapitalFlow,
  CapitalMovementsCard,
  CapitalSeries,
  LinkedTotal,
} from '@/lib/analytics/cards';
import { OTHER_LABEL } from '@/lib/reporting/chart-data';
import { drillUrl } from '@/lib/reporting/drill-link';
import { analyticsDrillOrigin } from '@/lib/reporting/drill-origin';
import type { ServiceContext } from '../context';
import { runReportQuery, type ReportTable } from '../reporting';
import type { AxisSelector, CellRef } from '../reporting/cell-ref';
import { cellOf, intervalHeaders, sumOf } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Capital movements (GLOSSARY): what was booked to Capital Categories over the Period,
 * money out and money in read apart by each amount's own sign (a Split line's own), so a sale and
 * a purchase in one Category never net. Transfers are left out and Split lines count by their own
 * Category (the reporting engine's base rows); nothing Unclassified counts. Amounts are positive
 * in both directions; only the net is signed.
 */

export const CAPITAL_MOVEMENTS = 'Capital movements';

/** How many Categories are named, one palette colour each; the rest fold into "Other". */
const NAMED_CATEGORIES = 7;

/** `OTHER_LABEL`'s key: no Category's, as theirs are UUIDs. */
const OTHER_KEY = 'other';

/** One direction's report, Categories by Interval, with what reads and links it. */
interface DirectionReport {
  report: ReportTable;
  /** The figure behind some rows (all of them unless said) in one Interval, or the whole Period. */
  figure: (value: number | null, cell: CellRef) => { value: number; href: string };
  total: LinkedTotal;
}

/** A Category with something booked in the Period. */
interface MovedCategory {
  key: string;
  label: string;
  /** Out plus in: what orders the Categories. */
  moved: number;
}

type Reports = Record<CapitalDirection, DirectionReport>;

const DIRECTIONS: readonly CapitalDirection[] = ['out', 'in'];

async function readDirection(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  direction: CapitalDirection,
): Promise<DirectionReport> {
  const report = await runReportQuery(ctx, {
    filters: { categoryGroupTypes: ['capital'], direction },
    dateRange: reading.range,
    rows: 'category',
    columns: reading.grain,
  });
  const target = { query: report.query, origin: analyticsDrillOrigin(reading.page) };
  return {
    report,
    figure: (value, cell) => ({ value: Math.abs(value ?? 0), href: drillUrl(target, cell) }),
    total: {
      value: report.total === null ? null : Math.abs(report.total),
      href: drillUrl(target, {}),
    },
  };
}

/** Every Category that moved either way, the largest movement first, then by name. */
function movedCategories(reports: Reports): MovedCategory[] {
  const byKey = new Map<string, MovedCategory>();
  for (const { report } of DIRECTIONS.map((direction) => reports[direction])) {
    for (const [r, { key, label }] of report.rows.entries()) {
      const total = Math.abs(report.rowTotals[r] ?? 0);
      if (key === null || total === 0) continue;
      byKey.set(key, { key, label, moved: (byKey.get(key)?.moved ?? 0) + total });
    }
  }
  return [...byKey.values()].sort((a, b) => b.moved - a.moved || a.label.localeCompare(b.label));
}

/** What some Categories moved together in one direction; null when they never did. */
function flowOf(
  { report, figure, total: whole }: DirectionReport,
  reading: AnalyticsReading,
  keys: readonly string[],
  selector: AxisSelector,
): CapitalFlow | null {
  const cell = cellOf(report);
  const cells = reading.intervals.map((interval) =>
    figure(sumOf(keys.map((key) => cell(key, interval.key))), {
      row: selector,
      column: interval.key,
    }),
  );
  const total = cells.reduce((sum, { value }) => sum + value, 0);
  if (total === 0) return null;
  const { href } = figure(total, { row: selector });
  return { total, share: whole.value ? total / whole.value : 0, href, cells };
}

/** The named Categories, each in its colour, then "Other", which keeps those it folds. */
function seriesOf(reports: Reports, reading: AnalyticsReading): CapitalSeries[] {
  const flows = (keys: readonly string[], selector: AxisSelector) => ({
    out: flowOf(reports.out, reading, keys, selector),
    in: flowOf(reports.in, reading, keys, selector),
  });
  const single = ({ key, label }: MovedCategory, slot: number | null): CapitalSeries => ({
    key,
    label,
    slot,
    ...flows([key], key),
  });
  const categories = movedCategories(reports);
  const named = categories.slice(0, NAMED_CATEGORIES);
  const rest = categories.slice(NAMED_CATEGORIES);
  const series = named.map((category, slot) => single(category, slot));
  if (rest.length === 0) return series;
  const other: CapitalSeries = {
    key: OTHER_KEY,
    label: OTHER_LABEL,
    slot: null,
    ...flows(
      rest.map(({ key }) => key),
      { except: named.map(({ key }) => key) },
    ),
    folded: rest.map((category) => single(category, null)),
  };
  return [...series, other];
}

export async function capitalMovements(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<CapitalMovementsCard> {
  const [out, moneyIn, both] = await Promise.all([
    readDirection(ctx, reading, 'out'),
    readDirection(ctx, reading, 'in'),
    runReportQuery(ctx, {
      filters: { categoryGroupTypes: ['capital'] },
      dateRange: reading.range,
    }),
  ]);
  const reports: Reports = { out, in: moneyIn };
  const series = seriesOf(reports, reading);
  return {
    id: 'capital-movements',
    name: CAPITAL_MOVEMENTS,
    isEmpty: series.length === 0,
    unconvertedCount: both.unconvertedCount,
    intervals: intervalHeaders(reading).map(({ key, label, isPartial, isCutShort }) => ({
      key: key!,
      label,
      isPartial: isPartial === true,
      ...(isCutShort && { isCutShort }),
    })),
    series,
    out: out.total,
    in: moneyIn.total,
    net: {
      value: both.total,
      href: drillUrl({ query: both.query, origin: analyticsDrillOrigin(reading.page) }, {}),
    },
  };
}
