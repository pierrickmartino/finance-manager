'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import type { ChartSource, RowTree } from '@/lib/reporting/chart-data';
import {
  compactValue,
  HEAT_HUE,
  HEAT_LEVELS,
  HEAT_PARTIAL_OUTLINE,
  type HeatText,
  toHeatmap,
  toTreeHeatmap,
  type AveragedHeatmapRow,
  type HeatmapCell,
  type HeatmapColumn,
  type HeatmapRow,
  type TreeHeatmapGroup,
} from '@/lib/reporting/heatmap';

/**
 * A table Card (docs/design-system.md, "Charts"): rows × columns as cells shaded in six
 * steps of `HEAT_HUE`, each a link to its Transactions. Rows that form a tree (Analytics'
 * Categories per interval) are drawn as one: a heading per type, each group a band of plain
 * subtotals, its Categories indented beneath it and shaded within their type. On Categories
 * per interval's page the tree adds an Average column beside Total, and its head row and first
 * column stay in view while the table scrolls (`isSticky`).
 */

interface Text {
  /** Every digit, for names and tooltips. */
  full: (value: number) => string;
  /** Whole francs, in thousands from 1000, for the narrow cells. */
  compact: (value: number) => string;
}

function useText(data: ChartSource, isSigned: boolean): Text {
  const fmt = useFormatter();
  return {
    full: (value) =>
      data.measure === 'count' ? String(value) : fmt.amount(value, { currency: 'CHF' }),
    compact: (value) => compactValue(value, data.measure, isSigned),
  };
}

/** `HEAT_HUE` as a CSS variable, for the inline shades. */
const HUE_VAR = `var(--color-${HEAT_HUE})`;

const shade = (mix: number) => `color-mix(in srgb, ${HUE_VAR} ${mix}%, var(--color-surface))`;

/** A level's number: light on the quiet shades, navy on the brightest (HEAT_LEVELS). */
const TEXT_CLASS: Record<HeatText, string> = { ink: 'text-ink', paper: 'text-paper' };

/** `HEAT_PARTIAL_OUTLINE`'s dashed edge, by its utility in globals.css. */
const OUTLINE_COLOUR: Record<typeof HEAT_PARTIAL_OUTLINE, string> = {
  'ramp-1': 'bg-dashed-edge',
};

/**
 * The running period, edged dashed, on the card: the cell's own background, so a sticky first
 * column scrolled over it covers it (an outline would be painted across that column).
 */
const PARTIAL_OUTLINE = OUTLINE_COLOUR[HEAT_PARTIAL_OUTLINE];

/** A sticky table's head cell: held at the top of the scrolling table, over the cells. */
const STICKY_HEAD_CLASS = 'sticky top-0 z-20 bg-surface py-1';

/**
 * A sticky table's first column: held where it starts, one border spacing in from the left, over
 * the cells scrolling beneath it, that spacing filled so nothing shows through beside it.
 */
const STICKY_FIRST_CLASS = 'sticky left-1 z-10 shadow-[-0.25rem_0_0_var(--color-surface)]';

/** Where the head row meets the first column: held at both edges, over either as they scroll. */
const STICKY_CORNER_CLASS =
  'sticky top-0 left-1 z-30 bg-surface shadow-[-0.25rem_0_0_var(--color-surface)]';

interface ColumnHeadsProps {
  columns: HeatmapColumn[];
  hasTotal: boolean;
  hasAverage?: boolean;
  isSticky?: boolean;
}

function ColumnHeads({
  columns,
  hasTotal,
  hasAverage = false,
  isSticky = false,
}: ColumnHeadsProps) {
  const sticky = isSticky ? STICKY_HEAD_CLASS : '';
  return (
    <thead>
      <tr>
        <td className={isSticky ? STICKY_CORNER_CLASS : ''} />
        {columns.map((column) => (
          <th
            key={column.fullLabel}
            scope="col"
            title={column.fullLabel}
            className={`px-1 text-center font-normal text-muted ${sticky}`}
          >
            {column.isPartial ? `${column.label}*` : column.label}
          </th>
        ))}
        {hasTotal && (
          <th scope="col" className={`px-1 text-right font-normal text-muted ${sticky}`}>
            Total
          </th>
        )}
        {hasAverage && (
          <th
            scope="col"
            title="Per complete Interval"
            className={`px-1 text-right font-normal text-muted ${sticky}`}
          >
            Average
          </th>
        )}
      </tr>
    </thead>
  );
}

interface CellProps {
  cell: HeatmapCell | null;
  column: HeatmapColumn;
  /** The row's whole label, for the cell's accessible name. */
  label: string;
  text: Text;
}

/** One shaded cell, a link to its Transactions; an empty, quiet one where nothing falls. */
function HeatCell({ cell, column, label, text }: CellProps) {
  if (!cell) return <td className="rounded-md bg-sunken/60" />;
  const level = HEAT_LEVELS[cell.level]!;
  return (
    <td className="p-0">
      <Link
        href={cell.href}
        aria-label={`${label}, ${column.fullLabel}: ${text.full(cell.value)}`}
        title={text.full(cell.value)}
        className={`block min-w-12 rounded-md px-1 py-2 text-center tabular-nums hover:ring-2 hover:ring-accent ${TEXT_CLASS[level.text]} ${column.isPartial ? PARTIAL_OUTLINE : ''}`}
        style={{ backgroundColor: shade(level.mix) }}
      >
        {text.compact(cell.value)}
      </Link>
    </td>
  );
}

/** A row's Total, the link to every Transaction behind it; a dash when it has none. */
function RowTotal({ row, text, className }: { row: HeatmapRow; text: Text; className: string }) {
  return (
    <td className={`pl-2 text-right whitespace-nowrap tabular-nums ${className}`}>
      {row.total === null ? (
        <span className="text-muted">—</span>
      ) : (
        <Link href={row.totalHref} className="hover:underline">
          {text.full(row.total)}
        </Link>
      )}
    </td>
  );
}

/**
 * A row's Average over the complete Intervals, plain like its Total, the link to its averaged
 * Drill-down; a dash when it has none.
 */
function RowAverage({
  row,
  text,
  className,
}: {
  row: AveragedHeatmapRow;
  text: Text;
  className: string;
}) {
  return (
    <td className={`pl-2 text-right whitespace-nowrap tabular-nums ${className}`}>
      {row.average === null || row.averageHref === null ? (
        <span className="text-muted">—</span>
      ) : (
        <Link
          href={row.averageHref}
          aria-label={`${row.label}, average per complete Interval: ${text.full(row.average)}`}
          className="hover:underline"
        >
          {text.full(row.average)}
        </Link>
      )}
    </td>
  );
}

function HeatScale() {
  return (
    <span className="flex gap-0.5" aria-hidden>
      {HEAT_LEVELS.map((level) => (
        <span
          key={level.mix}
          className="h-2 w-3 rounded-sm"
          style={{ backgroundColor: shade(level.mix) }}
        />
      ))}
    </span>
  );
}

const partialNote = (columns: HeatmapColumn[]) =>
  columns.some((column) => column.isPartial) ? ' · * dashed: period still running' : '';

interface HeatmapGridProps {
  data: ChartSource;
  /**
   * A tree's head row and first column stay in view as it scrolls, inside a table as tall as the
   * screen allows: Categories per interval's page, where the table is the page.
   */
  isSticky?: boolean;
}

export function HeatmapGrid({ data, isSticky = false }: HeatmapGridProps) {
  return data.rowTree ? (
    <TreeHeatmapGrid data={data} tree={data.rowTree} isSticky={isSticky} />
  ) : (
    <RankedHeatmapGrid data={data} />
  );
}

/** Rows ranked by their total, largest first, every cell shaded against the largest. */
function RankedHeatmapGrid({ data }: { data: ChartSource }) {
  const map = toHeatmap(data);
  const text = useText(data, map.isSigned);
  return (
    <figure className="min-h-0 overflow-x-auto">
      <table aria-label="Heatmap" className="w-full border-separate border-spacing-1 text-xs">
        <ColumnHeads columns={map.columns} hasTotal={map.hasTotal} />
        <tbody>
          {map.rows.map((row) => (
            <tr key={row.key}>
              <th
                scope="row"
                title={row.label}
                className="max-w-40 truncate pr-2 text-left font-medium"
              >
                {row.label}
              </th>
              {row.cells.map((cell, c) => (
                <HeatCell
                  key={map.columns[c]!.fullLabel}
                  cell={cell}
                  column={map.columns[c]!}
                  label={row.label}
                  text={text}
                />
              ))}
              {map.hasTotal && <RowTotal row={row} text={text} className="font-semibold" />}
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-2 flex items-center gap-2 text-xs text-muted">
        <HeatScale />
        Brighter is larger{partialNote(map.columns)}
      </figcaption>
    </figure>
  );
}

/** Rows as their tree: a heading per section, each group's subtotal band over its children. */
function TreeHeatmapGrid({
  data,
  tree,
  isSticky,
}: {
  data: ChartSource;
  tree: RowTree;
  isSticky: boolean;
}) {
  const map = toTreeHeatmap(data, tree);
  const text = useText(data, map.isSigned);
  const span = map.columns.length + 1 + (map.hasTotal ? 1 : 0) + (map.hasAverage ? 1 : 0);
  return (
    <figure
      className={
        // Scrolling both ways inside itself, so its head and first column can stick to its edges.
        isSticky ? 'max-h-[calc(100dvh-14rem)] min-h-64 overflow-auto' : 'min-h-0 overflow-x-auto'
      }
    >
      <table
        aria-label="Heatmap"
        className="w-full border-separate border-spacing-x-1 border-spacing-y-0.5 text-xs"
      >
        <ColumnHeads
          columns={map.columns}
          hasTotal={map.hasTotal}
          hasAverage={map.hasAverage}
          isSticky={isSticky}
        />
        {map.sections.map((section) => (
          <tbody key={section.label}>
            <tr>
              <th
                scope="rowgroup"
                colSpan={span}
                className="border-b border-rule pt-4 pb-1 text-left font-medium text-muted"
              >
                {/* Held at the left as the Intervals scroll, as the first column is. */}
                <span className={isSticky ? 'sticky left-1' : ''}>
                  {section.label}
                  {section.total !== null && (
                    <span className="ml-2 tabular-nums">{text.full(section.total)}</span>
                  )}
                  {section.average !== null && (
                    <span className="ml-2 tabular-nums">
                      · {text.full(section.average)} on average
                    </span>
                  )}
                </span>
              </th>
            </tr>
            {section.groups.map((group) => (
              <GroupRows
                key={group.subtotal.key}
                group={group}
                columns={map.columns}
                hasTotal={map.hasTotal}
                hasAverage={map.hasAverage}
                isSticky={isSticky}
                text={text}
              />
            ))}
          </tbody>
        ))}
      </table>
      {/* Held at the left as the table scrolls sideways, so the key stays readable. */}
      <figcaption
        className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted ${isSticky ? 'sticky left-0' : ''}`}
      >
        <span className="h-2 w-5 rounded-sm bg-sunken ring-1 ring-rule" aria-hidden />
        Group subtotal
        <span className="ml-2">
          <HeatScale />
        </span>
        Category: brighter is larger within its type{partialNote(map.columns)}
      </figcaption>
    </figure>
  );
}

interface GroupRowsProps {
  group: TreeHeatmapGroup;
  columns: HeatmapColumn[];
  hasTotal: boolean;
  hasAverage: boolean;
  isSticky: boolean;
  text: Text;
}

/**
 * A group's subtotal as a sunken band of plain bold figures, so it never outweighs what it adds
 * up, then its Categories on a tree line, each named in full for assistive technology.
 */
function GroupRows({ group, columns, hasTotal, hasAverage, isSticky, text }: GroupRowsProps) {
  const { subtotal, children } = group;
  // Narrower on a phone, so the Intervals keep most of the screen beside it.
  const first = isSticky ? `${STICKY_FIRST_CLASS} max-w-32 sm:max-w-48` : 'max-w-48';
  return (
    <>
      <tr className="bg-sunken">
        <th
          scope="row"
          title={subtotal.label}
          className={`${first} truncate rounded-l-md bg-sunken px-2 py-1.5 text-left text-sm font-semibold`}
        >
          {subtotal.label}
        </th>
        {subtotal.cells.map((cell, c) => {
          const column = columns[c]!;
          return (
            <td
              key={column.fullLabel}
              className={`rounded-md px-1 py-1.5 text-center font-semibold tabular-nums ${column.isPartial ? PARTIAL_OUTLINE : ''}`}
            >
              {cell === null ? (
                <span className="text-muted">—</span>
              ) : (
                <Link
                  href={cell.href}
                  aria-label={`${subtotal.label}, ${column.fullLabel}: ${text.full(cell.value)}`}
                  title={text.full(cell.value)}
                  className="hover:underline"
                >
                  {text.compact(cell.value)}
                </Link>
              )}
            </td>
          );
        })}
        {hasTotal && (
          <RowTotal
            row={subtotal}
            text={text}
            className={`text-sm font-semibold ${hasAverage ? '' : 'rounded-r-md pr-2'}`}
          />
        )}
        {hasAverage && (
          <RowAverage
            row={subtotal}
            text={text}
            className="rounded-r-md pr-2 text-sm font-semibold"
          />
        )}
      </tr>
      {children.map((child, i) => (
        <tr key={child.key}>
          <th
            scope="row"
            title={child.label}
            className={`${first} text-left font-normal ${isSticky ? 'bg-surface' : ''}`}
          >
            <span className="flex items-stretch">
              <span
                aria-hidden
                className={`ml-3 w-3 shrink-0 border-l border-rule-strong ${i === children.length - 1 ? 'h-1/2 self-start' : ''}`}
              >
                <span className="mt-[0.9rem] block border-t border-rule-strong" />
              </span>
              <span className="truncate py-1.5 pl-1 text-ink-soft">
                <span className="sr-only">{subtotal.label} › </span>
                {child.name}
              </span>
            </span>
          </th>
          {child.cells.map((cell, c) => (
            <HeatCell
              key={columns[c]!.fullLabel}
              cell={cell}
              column={columns[c]!}
              label={child.label}
              text={text}
            />
          ))}
          {hasTotal && <RowTotal row={child} text={text} className="text-ink-soft" />}
          {hasAverage && <RowAverage row={child} text={text} className="text-ink-soft" />}
        </tr>
      ))}
    </>
  );
}
