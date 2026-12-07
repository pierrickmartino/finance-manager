'use client';

import Link from 'next/link';
import { useId } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { useScrollFade } from '@/components/scroll-fade';
import { useRovingLinks } from '@/components/use-roving-links';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import {
  compactValue,
  HEAT_HUE,
  HEAT_LEVELS,
  HEAT_PARTIAL_OUTLINE,
  partialKey,
  UNCLASSIFIED_HUE,
  UNCLASSIFIED_LEVELS,
  type Heatmap,
  type HeatText,
  type AveragedHeatmapRow,
  type HeatmapCell,
  type HeatmapColumn,
  type HeatmapRow,
  type IntervalUnit,
  type TreeHeatmap,
  type TreeHeatmapGroup,
  type TreeHeatmapSection,
  type TreeHeatmapRow,
  type TreeHeatmapUnclassified,
} from '@/lib/reporting/heatmap';

/**
 * A table Card (docs/design-system.md, "Charts"): rows × columns as cells shaded in six
 * steps of `HEAT_HUE`, each a link to its Transactions. Rows that form a tree (Analytics'
 * Categories per interval) are drawn as one: a heading per type, each group a band of plain
 * subtotals, its Categories indented beneath it and shaded within their type. On Categories
 * per interval's page the tree adds an Average column beside Total, and its head row and first
 * column stay in view while the table scrolls (`isSticky`). What is still Unclassified follows,
 * set apart, its rows shaded in six steps of `UNCLASSIFIED_HUE` instead.
 */

interface Text {
  /** Every digit, for names and tooltips. */
  full: (value: number) => string;
  /**
   * Whole francs, for the totals and averages the table shows, as every other figure on Analytics
   * is: the cents stay in their tooltip and accessible name.
   */
  whole: (value: number) => string;
  /** Whole francs, in thousands from 1000, for the narrow cells. */
  compact: (value: number) => string;
}

/** A heatmap's amounts: sums in the Base currency, signed only when the table mixes in and out. */
function useText(isSigned: boolean): Text {
  const fmt = useFormatter();
  return {
    full: (value) => fmt.amount(value, { currency: BASE_CURRENCY }),
    whole: (value) => fmt.amount(value, { currency: BASE_CURRENCY, isWhole: true }),
    compact: (value) => compactValue(value, 'sum', isSigned),
  };
}

/** A scale of shades: the token they are mixed from into `surface`, and its steps. */
interface HeatScaleSpec {
  hue: typeof HEAT_HUE | typeof UNCLASSIFIED_HUE;
  levels: readonly { mix: number; text: HeatText }[];
}

/** The Categories' scale, of the ramp. */
const CATEGORY_SCALE: HeatScaleSpec = { hue: HEAT_HUE, levels: HEAT_LEVELS };

/** Unclassified's scale, of `warning`: attention, never a Category's ramp. */
const UNCLASSIFIED_SCALE: HeatScaleSpec = { hue: UNCLASSIFIED_HUE, levels: UNCLASSIFIED_LEVELS };

const shade = (scale: HeatScaleSpec, mix: number) =>
  `color-mix(in srgb, var(--color-${scale.hue}) ${mix}%, var(--color-surface))`;

/** A level's number: light on the quiet shades, dark on the brightest (HEAT_LEVELS). */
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

/*
 * The table's cells stand apart (its border spacing), and a cell scrolling under a sticky one
 * would show through those gaps. Each sticky cell fills the spacing beside it in `surface`, with a
 * blurless shadow the colour of the page: filler, not depth.
 */

/**
 * A sticky table's head cell: held at the top of the scrolling table, over the cells, the spacing
 * to its right and below it filled.
 */
const STICKY_HEAD_CLASS =
  'sticky top-0 z-20 bg-surface py-1 shadow-[0.25rem_0_0_var(--color-surface),0_0.125rem_0_var(--color-surface)]';

/**
 * A sticky table's first column: held where it starts, one border spacing in from the left, over
 * the cells scrolling beneath it, the spacing on both sides filled and a pixel above and below
 * (half the gap between rows; the next row's cell fills the other half).
 */
const STICKY_FIRST_CLASS =
  'sticky left-1 z-10 shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0_0_1px_var(--color-surface)]';

/** Where the head row meets the first column: held at both edges, over either as they scroll. */
const STICKY_CORNER_CLASS =
  'sticky top-0 left-1 z-30 bg-surface shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0.125rem_0_var(--color-surface)]';

interface ColumnHeadsProps {
  columns: HeatmapColumn[];
  hasTotal: boolean;
  /** The Interval the Average is per, when there is an Average column. */
  averagePer?: IntervalUnit;
  isSticky?: boolean;
}

function ColumnHeads({ columns, hasTotal, averagePer, isSticky = false }: ColumnHeadsProps) {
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
            // Named in full: "Dec 2025", not "Dec ’25 star".
            aria-label={column.fullLabel}
            // "Dec ’25*" stays one line: a wrapped head would stand taller than its cells' row.
            className={`px-1 text-center font-normal whitespace-nowrap text-muted ${sticky}`}
          >
            {column.isPartial ? `${column.label}*` : column.label}
          </th>
        ))}
        {hasTotal && (
          <th scope="col" className={`px-1 text-right font-normal text-muted ${sticky}`}>
            Total
          </th>
        )}
        {averagePer && (
          <th
            scope="col"
            title={`Per complete ${averagePer}: the * columns are left out`}
            aria-label={`Average per complete ${averagePer}`}
            className={`px-1 text-right leading-tight font-normal whitespace-nowrap text-muted ${sticky}`}
          >
            Average
            <span className="block text-[0.625rem]">per {averagePer}</span>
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
  /** The scale the cell's level steps through. */
  scale: HeatScaleSpec;
}

/** One shaded cell, a link to its Transactions; an empty, quiet one where nothing falls. */
function HeatCell({ cell, column, label, text, scale }: CellProps) {
  if (!cell) return <td className="rounded-md bg-sunken/60" />;
  const level = scale.levels[cell.level]!;
  return (
    <td className="p-0">
      <Link
        href={cell.href}
        aria-label={`${label}, ${column.fullLabel}: ${text.full(cell.value)}`}
        title={text.full(cell.value)}
        className={`block min-w-12 rounded-md px-1 py-2 text-center tabular-nums hover:ring-2 hover:ring-accent ${TEXT_CLASS[level.text]} ${column.isPartial ? PARTIAL_OUTLINE : ''}`}
        style={{ backgroundColor: shade(scale, level.mix) }}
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
        <Link
          href={row.totalHref}
          aria-label={`${row.label}, Total: ${text.full(row.total)}`}
          title={text.full(row.total)}
          // Rows stand close: on a touch screen it grows to clear 24px without reaching the next.
          className="hover:underline pointer-coarse:inline-block pointer-coarse:py-2"
        >
          {text.whole(row.total)}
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
  per,
  className,
}: {
  row: AveragedHeatmapRow;
  text: Text;
  /** The Interval it is per: "month". */
  per: IntervalUnit;
  className: string;
}) {
  const none = `Nothing booked in a complete ${per}`;
  return (
    <td className={`pl-2 text-right whitespace-nowrap tabular-nums ${className}`}>
      {row.average === null || row.averageHref === null ? (
        // Not zero by mistake: what it has falls only in the partial columns.
        <span className="text-muted" title={none}>
          <span aria-hidden>—</span>
          <span className="sr-only">{none}</span>
        </span>
      ) : (
        <Link
          href={row.averageHref}
          aria-label={`${row.label}, average per complete ${per}: ${text.full(row.average)}`}
          title={text.full(row.average)}
          className="hover:underline pointer-coarse:inline-block pointer-coarse:py-2"
        >
          {text.whole(row.average)}
        </Link>
      )}
    </td>
  );
}

function HeatScale({ scale = CATEGORY_SCALE }: { scale?: HeatScaleSpec }) {
  return (
    <span className="flex gap-0.5" aria-hidden>
      {scale.levels.map((level) => (
        <span
          key={level.mix}
          className="h-2 w-3 rounded-sm"
          style={{ backgroundColor: shade(scale, level.mix) }}
        />
      ))}
    </span>
  );
}

/** The key's line for the starred columns, after a separator; nothing when none is partial. */
const partialNote = (columns: HeatmapColumn[]) => {
  const key = partialKey(columns);
  return key ? ` · ${key}` : '';
};

/** The key's line for the Average: what it is per, or why there is none. */
function averageNote(map: TreeHeatmap): string {
  if (map.hasNoCompleteInterval) return ` · No average: no complete ${map.interval} in this Period`;
  if (!map.hasAverage) return '';
  const leftOut = map.columns.some((column) => column.isPartial) ? ', * columns left out' : '';
  return ` · Average: per complete ${map.interval}${leftOut}`;
}

/** Rows ranked by their total, largest first, every cell shaded against the largest. */
export function RankedHeatmapGrid({ map }: { map: Heatmap }) {
  const text = useText(map.isSigned);
  // Cut at the Card's edge on a narrow screen: the hidden side fades, so it reads as scrolling.
  const [fadeRef, fadeStyle] = useScrollFade<HTMLElement>();
  // One Tab stop for the whole table, its cells walked with the arrow keys.
  const [rovingRef, roving] = useRovingLinks(map);
  const hintId = useId();
  return (
    <figure ref={fadeRef} style={fadeStyle} className="min-h-0 overflow-x-auto">
      <p id={hintId} className="sr-only">
        Use the arrow keys to move between figures.
      </p>
      <table
        ref={rovingRef}
        {...roving}
        aria-label="Heatmap"
        aria-describedby={hintId}
        className="w-full border-separate border-spacing-1 text-xs"
      >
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
                  scale={CATEGORY_SCALE}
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

interface TreeHeatmapGridProps {
  map: TreeHeatmap;
  /** The table's accessible name: what it lays out. */
  label: string;
  isSticky: boolean;
}

/** Rows as their tree: a heading per section, each group's subtotal band over its children. */
export function TreeHeatmapGrid({ map, label, isSticky }: TreeHeatmapGridProps) {
  const text = useText(map.isSigned);
  const span = map.columns.length + 1 + (map.hasTotal ? 1 : 0) + (map.hasAverage ? 1 : 0);
  // One Tab stop for the whole table, its figures walked with the arrow keys (ADR-0034).
  const [rovingRef, roving] = useRovingLinks(map);
  const hintId = useId();
  return (
    <figure
      className={
        // Scrolling both ways inside itself, so its head and first column can stick to its edges;
        // a figure focused by the arrows scrolls clear of both. Positioned, so the text kept for
        // assistive technology in its far columns scrolls inside it, not out across the page.
        isSticky
          ? 'relative max-h-[calc(100dvh-14rem)] min-h-64 scroll-pt-9 scroll-pl-34 overflow-auto sm:scroll-pl-50'
          : 'relative min-h-0 overflow-x-auto'
      }
    >
      <p id={hintId} className="sr-only">
        Use the arrow keys to move between figures.
      </p>
      <table
        ref={rovingRef}
        {...roving}
        aria-label={label}
        aria-describedby={hintId}
        className="w-full border-separate border-spacing-x-1 border-spacing-y-0.5 text-xs"
      >
        <ColumnHeads
          columns={map.columns}
          hasTotal={map.hasTotal}
          averagePer={map.hasAverage ? map.interval : undefined}
          isSticky={isSticky}
        />
        {map.sections.map((section) => (
          <tbody key={section.label}>
            <SectionHeading section={section} span={span} isSticky={isSticky} text={text} />
            {section.groups.map((group) => (
              <GroupRows
                key={group.subtotal.key}
                group={group}
                columns={map.columns}
                hasTotal={map.hasTotal}
                hasAverage={map.hasAverage}
                per={map.interval}
                isSticky={isSticky}
                text={text}
              />
            ))}
          </tbody>
        ))}
        {map.unclassified && (
          <UnclassifiedRows
            section={map.unclassified}
            columns={map.columns}
            span={span}
            hasTotal={map.hasTotal}
            hasAverage={map.hasAverage}
            per={map.interval}
            isSticky={isSticky}
            text={text}
          />
        )}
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
        Category: brighter is larger within its type
        {map.unclassified && (
          <>
            <span className="ml-2">
              <HeatScale scale={UNCLASSIFIED_SCALE} />
            </span>
            Unclassified: brighter is larger
          </>
        )}
        {partialNote(map.columns)}
        {averageNote(map)}
      </figcaption>
    </figure>
  );
}

interface GroupRowsProps extends RowColumnsProps {
  group: TreeHeatmapGroup;
}

/**
 * A group's subtotal as a sunken band of plain bold figures, so it never outweighs what it adds
 * up, then its Categories on a tree line, each named in full for assistive technology.
 */
function GroupRows({ group, ...rest }: GroupRowsProps) {
  const { columns, hasTotal, hasAverage, per, isSticky, text } = rest;
  const { subtotal, children } = group;
  const first = firstColumnClass(isSticky);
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
                  // Rows stand close: on a touch screen it grows to clear 24px, as a Total does.
                  className="hover:underline pointer-coarse:inline-block pointer-coarse:py-2"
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
            per={per}
            className="rounded-r-md pr-2 text-sm font-semibold"
          />
        )}
      </tr>
      {children.map((child, i) => (
        <ChildRow
          key={child.key}
          row={child}
          parent={subtotal.label}
          isLast={i === children.length - 1}
          scale={CATEGORY_SCALE}
          {...rest}
        />
      ))}
    </>
  );
}

/** The first column's width: narrower on a phone, so the Intervals keep most of the screen. */
const firstColumnClass = (isSticky: boolean) =>
  isSticky ? `${STICKY_FIRST_CLASS} max-w-32 sm:max-w-48` : 'max-w-48';

interface RowColumnsProps {
  columns: HeatmapColumn[];
  hasTotal: boolean;
  hasAverage: boolean;
  /** The Interval the Average is per: "month". */
  per: IntervalUnit;
  isSticky: boolean;
  text: Text;
}

interface ChildRowProps extends RowColumnsProps {
  row: TreeHeatmapRow;
  /** What it falls under, said before its own name for assistive technology. */
  parent: string;
  isLast: boolean;
  scale: HeatScaleSpec;
}

/** A row on a tree line under what it falls under, shaded on `scale`, named in full. */
function ChildRow({ row, parent, isLast, scale, columns, ...rest }: ChildRowProps) {
  const { hasTotal, hasAverage, per, isSticky, text } = rest;
  return (
    <tr>
      <th
        scope="row"
        title={row.label}
        className={`${firstColumnClass(isSticky)} text-left font-normal ${isSticky ? 'bg-surface' : ''}`}
      >
        <span className="flex items-stretch">
          <span
            aria-hidden
            className={`ml-3 w-3 shrink-0 border-l border-rule-strong ${isLast ? 'h-1/2 self-start' : ''}`}
          >
            <span className="mt-[0.9rem] block border-t border-rule-strong" />
          </span>
          <span className="truncate py-1.5 pl-1 text-ink-soft">
            <span className="sr-only">{parent} › </span>
            {row.name}
          </span>
        </span>
      </th>
      {row.cells.map((cell, c) => (
        <HeatCell
          key={columns[c]!.fullLabel}
          cell={cell}
          column={columns[c]!}
          label={row.label}
          text={text}
          scale={scale}
        />
      ))}
      {hasTotal && <RowTotal row={row} text={text} className="text-ink-soft" />}
      {hasAverage && <RowAverage row={row} text={text} per={per} className="text-ink-soft" />}
    </tr>
  );
}

/**
 * What a section's heading says: its name, with its total and average when it has them (a type
 * does; Unclassified, whose rows carry its figures, does not).
 */
type SectionHeadline = Pick<TreeHeatmapSection, 'label'> &
  Partial<Pick<TreeHeatmapSection, 'total' | 'average'>>;

interface SectionHeadingProps {
  section: SectionHeadline;
  span: number;
  isSticky: boolean;
  text: Text;
}

/** A section's quiet heading across the table: its name, then any total and average. */
function SectionHeading({ section, span, isSticky, text }: SectionHeadingProps) {
  const { label, total = null, average = null } = section;
  return (
    <tr>
      <th
        scope="rowgroup"
        colSpan={span}
        className="border-b border-rule pt-4 pb-1 text-left font-medium text-muted"
      >
        {/* Held at the left as the Intervals scroll, as the first column is. */}
        {/* Its separators said aloud too: "Income, total CHF 100'700.00, CHF 7'850.00 on average". */}
        <span className={isSticky ? 'sticky left-1' : ''}>
          {label}
          {total !== null && (
            <span className="ml-2 tabular-nums">
              <span className="sr-only">, total </span>
              {text.full(total)}
            </span>
          )}
          {average !== null && (
            <span className="ml-2 tabular-nums">
              <span aria-hidden>· </span>
              <span className="sr-only">, </span>
              {text.full(average)} on average
            </span>
          )}
        </span>
      </th>
    </tr>
  );
}

interface UnclassifiedRowsProps extends RowColumnsProps {
  section: TreeHeatmapUnclassified;
  span: number;
}

/**
 * What is still Unclassified, last and set apart: its heading (its label alone), then money in
 * and money out on a tree line under it, shaded on the warning scale against their own largest cell.
 */
function UnclassifiedRows({ section, span, ...rest }: UnclassifiedRowsProps) {
  return (
    <tbody>
      <SectionHeading section={section} span={span} isSticky={rest.isSticky} text={rest.text} />
      {section.rows.map((row, i) => (
        <ChildRow
          key={row.key}
          row={row}
          parent={section.label}
          isLast={i === section.rows.length - 1}
          scale={UNCLASSIFIED_SCALE}
          {...rest}
        />
      ))}
    </tbody>
  );
}
