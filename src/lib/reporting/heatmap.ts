import type { Measure, ReportHeader } from '@/server/services/reporting';
import { UNCLASSIFIED_LABEL } from '@/lib/reporting/axes';
import { divideRounded } from './average';
import type { ChartSource, RowTree, RowTreeChild } from './chart-data';
import { intervalLabel, isRunningInterval } from './interval-label';

/**
 * A table Card: the engine's rows × columns grid as a heatmap, each
 * cell shaded by its size against the largest cell (ADR-0009, now in the ramp). Rows keep the
 * source's order; every cell keeps its drill-down link. The component only draws what this returns.
 */

/** The token the shades are mixed from, into the card's `surface`. */
export const HEAT_HUE = 'ramp-3' as const;

/** The token a level's number is written in: near-white `ink`, or the page's dark `paper`. */
export type HeatText = 'ink' | 'paper';

/**
 * The shades, quietest first: how much of `HEAT_HUE` is mixed into the dark card, so the
 * largest cell is the brightest. Stepped, not continuous, so the number on each shade passes
 * AA: `ink` on the first five (≥ 4.7:1), dark `paper` on the full hue (5.8:1). Between those
 * two a continuous shade would fail both. Checked by src/lib/color/design-tokens.test.ts.
 */
export const HEAT_LEVELS: readonly { mix: number; text: HeatText }[] = [
  { mix: 8, text: 'ink' },
  { mix: 24, text: 'ink' },
  { mix: 40, text: 'ink' },
  { mix: 56, text: 'ink' },
  { mix: 72, text: 'ink' },
  { mix: 100, text: 'paper' },
];

/** The token Unclassified's shades are mixed from: attention, never a Category's ramp. */
export const UNCLASSIFIED_HUE = 'warning' as const;

/**
 * Unclassified's shades, quietest first, as HEAT_LEVELS but of `UNCLASSIFIED_HUE`: `ink` on the
 * first four (≥ 5.8:1), dark `paper` on the last two (≥ 6.1:1). The amber is light, so it
 * changes text sooner than the ramp. Checked by src/lib/color/design-tokens.test.ts.
 */
export const UNCLASSIFIED_LEVELS: readonly { mix: number; text: HeatText }[] = [
  { mix: 8, text: 'ink' },
  { mix: 20, text: 'ink' },
  { mix: 32, text: 'ink' },
  { mix: 44, text: 'ink' },
  { mix: 76, text: 'paper' },
  { mix: 100, text: 'paper' },
];

/** The token a loss's shades are mixed from: money lost, as a negative figure is written. */
export const LOSS_HUE = 'negative' as const;

/**
 * A loss's shades (a Profit or a Net cash flow below zero), quietest first, as HEAT_LEVELS but of
 * `LOSS_HUE`, so a bad month never looks like a good one of its size (ADR-0047): `ink` on the
 * first four, dark `paper` on the last two. Checked by src/lib/color/design-tokens.test.ts.
 */
export const LOSS_LEVELS: readonly { mix: number; text: HeatText }[] = [
  { mix: 8, text: 'ink' },
  { mix: 18, text: 'ink' },
  { mix: 28, text: 'ink' },
  { mix: 38, text: 'ink' },
  { mix: 82, text: 'paper' },
  { mix: 100, text: 'paper' },
];

/** The token the below-usual shades are mixed from: a clay, neither a state nor the accent. */
export const BELOW_HUE = 'ramp-below' as const;

/** A shade of a scale: the token mixed into the card's `surface`, how much, and its number's text. */
export interface HeatShade {
  hue: typeof HEAT_HUE | typeof BELOW_HUE | 'rule';
  mix: number;
  text: HeatText;
  /** What it says of a cell, in words for assistive technology. */
  meaning: string;
}

/**
 * The Categories' shades against their own average (GLOSSARY: Interval, averages use complete
 * ones only), far below to far above: the clay below, a neutral `rule` for the usual (not the
 * subtotal band's `sunken`), the ramp's teal above, each side brighter the further it strays. Three steps a side at the same mixes, so
 * neither side outshouts the other; `ink` on every one (≥ 4.7:1). The two hues stay apart under
 * every simulated colour-vision deficiency. Checked by src/lib/color/design-tokens.test.ts.
 */
export const DEVIATION_LEVELS: readonly HeatShade[] = [
  { hue: BELOW_HUE, mix: 72, text: 'ink', meaning: 'far below usual' },
  { hue: BELOW_HUE, mix: 44, text: 'ink', meaning: 'below usual' },
  { hue: BELOW_HUE, mix: 20, text: 'ink', meaning: 'a little below usual' },
  { hue: 'rule', mix: 100, text: 'ink', meaning: 'usual' },
  { hue: HEAT_HUE, mix: 20, text: 'ink', meaning: 'a little above usual' },
  { hue: HEAT_HUE, mix: 44, text: 'ink', meaning: 'above usual' },
  { hue: HEAT_HUE, mix: 72, text: 'ink', meaning: 'far above usual' },
];

/** The usual step of DEVIATION_LEVELS. */
const USUAL_LEVEL = (DEVIATION_LEVELS.length - 1) / 2;

/** How far from its average, in percent of it, a cell takes each further step: 10%, 30%, 60%. */
const DEVIATION_STEPS = [10, 30, 60] as const;

/**
 * A cell's step on DEVIATION_LEVELS against its row's average (never zero): above when it goes
 * further the average's way (more spent in a row of spending), below when less, a refund in a row
 * of spending the furthest below. In whole minor units, so a step's edge is exact.
 */
export function deviationLevel(value: number, average: number): number {
  const usual = Math.abs(average);
  const along = value * Math.sign(average);
  const distance = Math.abs(along - usual) * 100;
  const steps = DEVIATION_STEPS.filter((percent) => distance >= percent * usual).length;
  return USUAL_LEVEL + (along < usual ? -steps : steps);
}

export interface HeatmapColumn {
  /** The column's axis key: its Interval (`2026-10`, `2026-Q4`, `2026`). */
  key: string | null;
  /** Short, for the narrow column head: "Oct" for "Oct 2026". */
  label: string;
  /** Every word, for the cells' accessible names. */
  fullLabel: string;
  isPartial: boolean;
  /** Partial because it is still running; a partial column that is not was cut short. */
  isRunning: boolean;
}

export interface HeatmapCell {
  value: number;
  href: string;
  /**
   * Index into the scale its table is shaded on (HEAT_LEVELS, or DEVIATION_LEVELS for a tree's
   * Categories); null where it is not compared: a partial column, or a row with no average.
   */
  level: number | null;
}

export interface HeatmapRow {
  /** The row's axis key (`none` for the "none" bucket): unique where labels may not be. */
  key: string;
  label: string;
  /** Null where no Transaction falls. */
  cells: (HeatmapCell | null)[];
  total: number | null;
  totalHref: string;
}

export interface Heatmap {
  columns: HeatmapColumn[];
  rows: HeatmapRow[];
  /** A Total column is drawn only when there is more than one column to add up. */
  hasTotal: boolean;
  /** Whether the cells show their sign: only when the table mixes positive and negative. */
  isSigned: boolean;
}

const MONTH_LABEL = /^([A-Z][a-z]{2}) \d{2}(\d{2})$/;

/**
 * A column per header, a month's label shortened to its name ("Oct"), or to its name and year
 * ("Dec ’25") where the name comes twice: a Period of 13 months starts and ends in the same month.
 */
function columns(headers: readonly ReportHeader[]): HeatmapColumn[] {
  const months = headers.map((header) => MONTH_LABEL.exec(header.label));
  const count = new Map<string, number>();
  for (const month of months) {
    if (month) count.set(month[1]!, (count.get(month[1]!) ?? 0) + 1);
  }
  return headers.map((header, h) => {
    const month = months[h];
    const label = !month
      ? header.label
      : count.get(month[1]!)! > 1
        ? `${month[1]} ’${month[2]}`
        : month[1]!;
    return {
      key: header.key,
      label,
      fullLabel: intervalLabel(header),
      isPartial: header.isPartial,
      isRunning: isRunningInterval(header),
    };
  });
}

/**
 * The key's line for the partial columns' marks, each head's "partial" or "to date" (GLOSSARY:
 * Interval) said in full: cut short by the Period's start, still running, or both; null when
 * every column is complete.
 */
export function partialKey(columns: readonly HeatmapColumn[]): string | null {
  const partial = columns.filter((column) => column.isPartial);
  const lines = [
    partial.some((column) => !column.isRunning) && "partial: cut short by the Period's start",
    partial.some((column) => column.isRunning) && 'to date: still running',
  ].filter((line) => line !== false);
  return lines.length === 0 ? null : lines.join(' · ');
}

/**
 * The source without its running column while nothing is booked in it (the first days of a
 * month): a column of empty cells says nothing, so the key names it instead. Its Totals are the
 * same either way; an average never counts it.
 */
function withoutEmptyRunning(data: ChartSource): {
  data: ChartSource;
  dropped: ReportHeader | null;
} {
  const last = data.columns.length - 1;
  const running = data.columns[last];
  const isEmpty = data.cells.every((row) => (row[last] ?? null) === null);
  if (!running || !isRunningInterval(running) || !isEmpty || last === 0) {
    return { data, dropped: null };
  }
  const cut = <T>(values: readonly T[]) => values.slice(0, last);
  return {
    data: {
      ...data,
      columns: cut(data.columns),
      cells: data.cells.map(cut),
      columnTotals: cut(data.columnTotals),
      hrefs: {
        ...data.hrefs,
        cells: data.hrefs.cells.map(cut),
        columnTotals: cut(data.hrefs.columnTotals),
      },
    },
    dropped: running,
  };
}

/** What one column is, by its key, for the Average's "per month": an Interval when it can't tell. */
export type IntervalUnit = 'day' | 'month' | 'quarter' | 'year' | 'Interval';

const UNIT_KEYS: readonly [IntervalUnit, RegExp][] = [
  ['day', /^\d{4}-\d{2}-\d{2}$/],
  ['month', /^\d{4}-\d{2}$/],
  ['quarter', /^\d{4}-Q[1-4]$/],
  ['year', /^\d{4}$/],
];

function intervalUnit(columns: readonly HeatmapColumn[]): IntervalUnit {
  const key = columns[0]?.key ?? '';
  return UNIT_KEYS.find(([, pattern]) => pattern.test(key))?.[0] ?? 'Interval';
}

/** The heat level for a size from 0 (none) to 1 (the largest cell). */
export function heatLevel(share: number): number {
  const last = HEAT_LEVELS.length - 1;
  return Math.min(last, Math.max(0, Math.ceil(share * HEAT_LEVELS.length) - 1));
}

/** The size every cell is shaded against: the largest of `rows` by magnitude. */
function largestCell(data: ChartSource, rows: readonly number[]): number {
  const values = rows.flatMap((r) => data.cells[r] ?? []);
  return Math.max(0, ...values.map((value) => Math.abs(value ?? 0)));
}

/** Row `r` of the source as a heatmap row, its cells shaded against `largest`. */
function heatRow(data: ChartSource, r: number, largest: number): HeatmapRow {
  return {
    key: data.rows[r]!.key ?? 'none',
    label: data.rows[r]!.label,
    cells: data.columns.map((_, c) => {
      const value = data.cells[r]?.[c] ?? null;
      if (value === null) return null;
      const share = largest === 0 ? 0 : Math.abs(value) / largest;
      return { value, href: data.hrefs.cells[r]![c]!, level: heatLevel(share) };
    }),
    total: data.rowTotals[r] ?? null,
    totalHref: data.hrefs.rowTotals[r]!,
  };
}

function isSignedSource(data: ChartSource): boolean {
  const values = data.cells.flat().filter((value): value is number => value !== null);
  return values.some((value) => value > 0) && values.some((value) => value < 0);
}

/** A table's rows in the source's order, every cell shaded against the largest. */
export function toHeatmap(data: ChartSource): Heatmap {
  const all = data.rows.map((_, r) => r);
  const largest = largestCell(data, all);
  return {
    columns: columns(data.columns),
    rows: all.map((r) => heatRow(data, r, largest)),
    hasTotal: data.columns.length > 1,
    isSigned: isSignedSource(data),
  };
}

/** A row of a tree heatmap, with its Average when the source links one. */
export interface AveragedHeatmapRow extends HeatmapRow {
  /** Its complete columns' sum over their number; null with none, or nothing in them. */
  average: number | null;
  averageHref: string | null;
}

/** A child row of a tree heatmap: its own name to show, its whole label to be named by. */
export interface TreeHeatmapRow extends AveragedHeatmapRow {
  name: string;
}

export interface TreeHeatmapGroup {
  /** The group's subtotal: drawn plain, so it never drowns its children. */
  subtotal: AveragedHeatmapRow;
  children: TreeHeatmapRow[];
}

export interface TreeHeatmapSection {
  label: string;
  /** The sum of its group subtotals; null when none has a value. */
  total: number | null;
  /** Its groups' complete columns averaged, as a row's; null without an Average column. */
  average: number | null;
  groups: TreeHeatmapGroup[];
}

/**
 * What is still Unclassified, set apart after the sections: money in and money out each a row,
 * its cells' levels indexing UNCLASSIFIED_LEVELS, shaded against its own largest cell. Headed by
 * its label alone: its rows carry the figures, since summing them would net in against out.
 */
export interface TreeHeatmapUnclassified {
  label: string;
  rows: TreeHeatmapRow[];
}

/** How a tree heatmap's cells are written: whole francs, or thousands when a figure is too wide. */
export type CellUnit = 'whole' | 'thousands';

export interface TreeHeatmap {
  columns: HeatmapColumn[];
  /** One unit for every cell, so a column compares at a glance. */
  unit: CellUnit;
  /** What each column is: "month" for a Period read by month. */
  interval: IntervalUnit;
  /** The running column, left out while nothing is booked in it; null when it is drawn. */
  emptyRunning: HeatmapColumn | null;
  sections: TreeHeatmapSection[];
  /** Null when the tree holds nothing Unclassified. */
  unclassified: TreeHeatmapUnclassified | null;
  hasTotal: boolean;
  /**
   * An Average column is drawn beside Total: only when the source links one and some column is
   * complete, for an average uses complete Intervals only.
   */
  hasAverage: boolean;
  /**
   * How the Categories are shaded: against their own average (DEVIATION_LEVELS) when there is
   * one, else by size within their type (HEAT_LEVELS). Unclassified is always shaded by size.
   */
  shading: 'deviation' | 'size';
  /** The source links an Average, but no column is complete: the key says why there is none. */
  hasNoCompleteInterval: boolean;
  isSigned: boolean;
}

/** The indexes of the columns that are complete: neither cut short nor still running. */
const completeColumns = (data: ChartSource): number[] =>
  data.columns.flatMap((column, c) => (column.isPartial ? [] : [c]));

/**
 * Some rows' cells in the complete columns, summed and averaged over those columns, rounded as
 * the engine rounds so the Drill-down reproduces it (GLOSSARY: Interval, averages use complete
 * ones only). A gap counts as zero; null with no complete column, or nothing in them.
 */
function averageOf(data: ChartSource, rows: readonly number[], complete: readonly number[]) {
  const values = rows.flatMap((r) => complete.map((c) => data.cells[r]?.[c] ?? null));
  const present = values.filter((value): value is number => value !== null);
  if (complete.length === 0 || present.length === 0) return null;
  return divideRounded(
    present.reduce((sum, value) => sum + value, 0),
    complete.length,
  );
}

/** Row `r` as a tree heatmap row: shaded against `largest`, with its Average when linked. */
function averagedRow(data: ChartSource, r: number, largest: number): AveragedHeatmapRow {
  const hrefs = data.rowAverageHrefs;
  return {
    ...heatRow(data, r, largest),
    average: hrefs ? averageOf(data, [r], completeColumns(data)) : null,
    averageHref: hrefs?.[r] ?? null,
  };
}

/**
 * A Category row shaded against its own average: each cell of a complete column on
 * DEVIATION_LEVELS, the partial columns' cells (and every cell of a row with no average) left
 * uncompared.
 */
function againstAverage(data: ChartSource, row: AveragedHeatmapRow): AveragedHeatmapRow {
  const { average } = row;
  return {
    ...row,
    cells: row.cells.map((cell, c) =>
      cell === null
        ? null
        : {
            ...cell,
            level:
              average === null || average === 0 || data.columns[c]!.isPartial
                ? null
                : deviationLevel(cell.value, average),
          },
    ),
  };
}

/**
 * The source with its spending rows read positive (ADR-0033: spending reads positive wherever a
 * figure is only spending): a spending section's subtotals and Categories, and Unclassified money
 * out. A refund among them reads negative. Their links still open what was booked.
 */
function spendingPositive(data: ChartSource, tree: RowTree): ChartSource {
  const spending = new Set([
    ...tree.sections
      .filter((section) => section.isSpending)
      .flatMap((section) =>
        section.groups.flatMap((group) => [group.row, ...group.children.map((child) => child.row)]),
      ),
    ...(tree.unclassified ?? []).filter((child) => child.isSpending).map((child) => child.row),
  ]);
  if (spending.size === 0) return data;
  // Taken from zero, not negated: a zero stays 0, never -0.
  const negate = (value: number | null) => (value === null ? null : 0 - value);
  return {
    ...data,
    cells: data.cells.map((row, r) => (spending.has(r) ? row.map(negate) : row)),
    rowTotals: data.rowTotals.map((total, r) => (spending.has(r) ? negate(total) : total)),
  };
}

/** Cells from this size (CHF 100'000, in minor units) on are written in thousands. */
const THOUSANDS_FROM = 100_000_00;

/** Whole francs, unless some cell in the tree (a subtotal's included) is too wide for them. */
function cellUnit(data: ChartSource, tree: RowTree): CellUnit {
  const rows = [
    ...tree.sections.flatMap((section) =>
      section.groups.flatMap((group) => [group.row, ...group.children.map((child) => child.row)]),
    ),
    ...(tree.unclassified ?? []).map((child) => child.row),
  ];
  return largestCell(data, rows) >= THOUSANDS_FROM ? 'thousands' : 'whole';
}

/**
 * A tree heatmap's cell as text, in its table's one unit: whole francs as the formatter groups
 * them (`whole`, given minor units), or thousands to one decimal ("7.9k"), signed with the
 * formatter's hyphen-minus as the Totals are.
 */
export function cellText(value: number, unit: CellUnit, whole: (minor: number) => string): string {
  if (unit === 'whole') return whole(value);
  const thousands = (Math.round(Math.abs(value) / 100_00) / 10).toFixed(1);
  return value < 0 ? `-${thousands}k` : `${thousands}k`;
}

/** The sum of some rows' Totals; null when none has one. */
function totalOf(data: ChartSource, rows: readonly number[]): number | null {
  const totals = rows
    .map((r) => data.rowTotals[r] ?? null)
    .filter((total): total is number => total !== null);
  return totals.length === 0 ? null : totals.reduce((sum, total) => sum + total, 0);
}

/** The tree's Unclassified rows as their own section, or null when it holds none. */
function unclassifiedOf(
  data: ChartSource,
  children: readonly RowTreeChild[] = [],
): TreeHeatmapUnclassified | null {
  if (children.length === 0) return null;
  const rows = children.map((child) => child.row);
  const largest = largestCell(data, rows);
  return {
    label: UNCLASSIFIED_LABEL,
    rows: children.map((child) => ({
      ...averagedRow(data, child.row, largest),
      name: child.label,
    })),
  };
}

/**
 * A heatmap whose rows form a tree (Categories per interval): the tree's order, not the largest
 * first. Each Category is shaded against its own average, so a month out of the ordinary stands
 * out in a small Category as in a large one; with no average to compare with, against the largest
 * Category cell of its own section, so Expense is not washed out by Income. No subtotal is
 * shaded. What is still Unclassified follows, set apart and shaded against its own largest cell.
 */
export function toTreeHeatmap(source: ChartSource, tree: RowTree): TreeHeatmap {
  const { data: booked, dropped } = withoutEmptyRunning(source);
  const data = spendingPositive(booked, tree);
  const isAveraged = data.rowAverageHrefs !== undefined;
  const hasComplete = completeColumns(data).length > 0;
  const shading = isAveraged && hasComplete ? 'deviation' : 'size';
  const category = (row: AveragedHeatmapRow) =>
    shading === 'deviation' ? againstAverage(data, row) : row;
  const sections = tree.sections.map((section) => {
    const children = section.groups.flatMap((group) => group.children.map((child) => child.row));
    const largest = largestCell(data, children);
    const subtotals = section.groups.map((group) => group.row);
    return {
      label: section.label,
      total: totalOf(data, subtotals),
      average: data.rowAverageHrefs ? averageOf(data, subtotals, completeColumns(data)) : null,
      groups: section.groups.map((group) => ({
        subtotal: averagedRow(data, group.row, largest),
        children: group.children.map((child) => ({
          ...category(averagedRow(data, child.row, largest)),
          name: child.label,
        })),
      })),
    };
  });
  // Labelled before the empty running column is left out, so "Dec ’25" keeps its year beside
  // the "Dec ’26" the key names.
  const labelled = columns(source.columns);
  const heads = labelled.slice(0, data.columns.length);
  return {
    columns: heads,
    unit: cellUnit(data, tree),
    interval: intervalUnit(heads),
    emptyRunning: dropped ? labelled.at(-1)! : null,
    sections,
    unclassified: unclassifiedOf(data, tree.unclassified),
    hasTotal: data.columns.length > 1,
    shading,
    hasAverage: isAveraged && hasComplete,
    hasNoCompleteInterval: isAveraged && !hasComplete,
    isSigned: isSignedSource(data),
  };
}

/** A cell's short text: whole francs (or a count), in thousands from 1000. */
export function compactValue(value: number, measure: Measure, isSigned: boolean): string {
  const units = Math.abs(measure === 'count' ? value : value / 100);
  const text =
    units >= 1000 ? `${(Math.round(units / 100) / 10).toFixed(1)}k` : String(Math.round(units));
  // The hyphen-minus the formatter writes, so a cell and its row's Total sign alike.
  return isSigned && value < 0 ? `-${text}` : text;
}
