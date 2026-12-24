'use client';

import { ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { useCallback, useId, type CSSProperties, type ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { usePinnedColumns } from '@/components/pinned-columns';
import { scrollFadeMask, useScrollEdges } from '@/components/scroll-fade';
import { useReturnPlace } from '@/components/use-return-place';
import { useRovingLinks } from '@/components/use-roving-links';
import { BASE_CURRENCY } from '@/lib/currency';
import {
  BELOW_HUE,
  cellText,
  compactValue,
  DEVIATION_LEVELS,
  HEAT_HUE,
  HEAT_LEVELS,
  LOSS_HUE,
  LOSS_LEVELS,
  partialKey,
  UNCLASSIFIED_HUE,
  UNCLASSIFIED_LEVELS,
  type Heatmap,
  type CellUnit,
  type HeatShade,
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
 * A table Card (docs/design-system/charts.md, "Charts"): rows × columns as cells shaded in six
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
  /** The narrow cells: whole francs in thousands from 1000, or in the table's one `unit`. */
  compact: (value: number) => string;
}

interface TextOptions {
  /**
   * Whether the figures the table shows carry the currency. A table that states it once, in its
   * corner, writes none (its names and tooltips keep it).
   */
  hasCurrency?: boolean;
  /** The one unit every cell is written in; without it, each cell picks its own. */
  unit?: CellUnit;
}

/** A heatmap's amounts: sums in the Base currency, signed only when the table mixes in and out. */
function useText(isSigned: boolean, { hasCurrency = true, unit }: TextOptions = {}): Text {
  const fmt = useFormatter();
  const whole = (value: number) =>
    fmt.amount(value, { ...(hasCurrency ? { currency: BASE_CURRENCY } : {}), isWhole: true });
  return {
    full: (value) => fmt.amount(value, { currency: BASE_CURRENCY }),
    whole,
    compact: (value) =>
      unit
        ? cellText(value, unit, (minor) => fmt.amount(minor, { isWhole: true }))
        : compactValue(value, 'sum', isSigned),
  };
}

/** A step of a scale: the token mixed into `surface`, how much, its number's text and meaning. */
interface ScaleShade {
  hue: HeatShade['hue'] | typeof UNCLASSIFIED_HUE | typeof LOSS_HUE;
  mix: number;
  text: HeatText;
  /** What the shade says of a cell, added to its name; none where size alone is shown. */
  meaning?: string;
}

/** A scale of shades, quietest first, as a cell's level indexes them. */
type HeatScaleSpec = readonly ScaleShade[];

/** The Categories' scale by size, of the ramp. */
const CATEGORY_SCALE: HeatScaleSpec = HEAT_LEVELS.map((level) => ({ ...level, hue: HEAT_HUE }));

/** The Categories' scale against their own average: clay below, teal above. */
const DEVIATION_SCALE: HeatScaleSpec = DEVIATION_LEVELS;

/** Unclassified's scale, of `warning`: attention, never a Category's ramp. */
const UNCLASSIFIED_SCALE: HeatScaleSpec = UNCLASSIFIED_LEVELS.map((level) => ({
  ...level,
  hue: UNCLASSIFIED_HUE,
}));

/** A loss's scale, of `negative`: a Profit or Net cash flow below zero (ADR-0047). */
const LOSS_SCALE: HeatScaleSpec = LOSS_LEVELS.map((level) => ({
  ...level,
  hue: LOSS_HUE,
  meaning: 'a loss',
}));

/**
 * Each hue a scale mixes from, its variable written out: Tailwind only emits a theme variable a
 * source file names, and a name built at run time is never seen.
 */
const HUE_VARIABLE: Record<ScaleShade['hue'], string> = {
  [HEAT_HUE]: 'var(--color-ramp-3)',
  [BELOW_HUE]: 'var(--color-ramp-below)',
  rule: 'var(--color-rule)',
  [UNCLASSIFIED_HUE]: 'var(--color-warning)',
  [LOSS_HUE]: 'var(--color-negative)',
};

const shade = ({ hue, mix }: ScaleShade) =>
  `color-mix(in srgb, ${HUE_VARIABLE[hue]} ${mix}%, var(--color-surface))`;

/** A level's number: light on the quiet shades, dark on the brightest (HEAT_LEVELS). */
const TEXT_CLASS: Record<HeatText, string> = { ink: 'text-ink', paper: 'text-paper' };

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
  'sticky left-1 z-10 shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0_0_1px_var(--color-surface)] group-data-[before]/scroll:shadow-[-0.25rem_0_0_var(--color-surface),0.1875rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-rule-strong),0_0_0_1px_var(--color-surface)]';

/** Where the head row meets the first column: held at both edges, over either as they scroll. */
const STICKY_CORNER_CLASS =
  'sticky top-0 left-1 z-30 bg-surface shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0.125rem_0_var(--color-surface)] group-data-[before]/scroll:shadow-[-0.25rem_0_0_var(--color-surface),0.1875rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-rule-strong),0_0.125rem_0_var(--color-surface)]';

/*
 * On a tile wide enough (`@2xl`), Total and the Average are held at the right edge as the first
 * column is at the left, so the answers stay beside the names: the Average one spacing in, Total
 * left of it at `--total-right` (`usePinnedColumns`). Narrower, they scroll with the Intervals.
 * While cells hide under the first column or the pinned ones, a `rule-strong` hairline marks the
 * edge they pass under, drawn in the spacing beside it (`data-before`, `data-after`).
 */

const PIN_TOTAL_CLASS =
  '@2xl:sticky @2xl:right-(--total-right) @2xl:z-10 @2xl:shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0_0_1px_var(--color-surface)] @2xl:group-data-[after]/scroll:shadow-[-0.1875rem_0_0_var(--color-surface),-0.25rem_0_0_var(--color-rule-strong),0.25rem_0_0_var(--color-surface),0_0_0_1px_var(--color-surface)]';

const PIN_AVERAGE_CLASS =
  '@2xl:sticky @2xl:right-1 @2xl:z-10 @2xl:shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0_0_1px_var(--color-surface)]';

/** Total's head, pinned: over the cells and their heads, its edge marked like its cells'. */
const PIN_TOTAL_HEAD_CLASS =
  '@2xl:right-(--total-right) @2xl:z-30 @2xl:shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0.125rem_0_var(--color-surface)] @2xl:group-data-[after]/scroll:shadow-[-0.1875rem_0_0_var(--color-surface),-0.25rem_0_0_var(--color-rule-strong),0.25rem_0_0_var(--color-surface),0_0.125rem_0_var(--color-surface)]';

const PIN_AVERAGE_HEAD_CLASS =
  '@2xl:right-1 @2xl:z-30 @2xl:shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0.125rem_0_var(--color-surface)]';

interface ColumnHeadsProps {
  columns: HeatmapColumn[];
  hasTotal: boolean;
  /** The Interval the Average is per, when there is an Average column. */
  averagePer?: IntervalUnit;
  isSticky?: boolean;
  /** Total alone is held at the right edge, its table's head row scrolling with the page. */
  isTotalPinned?: boolean;
  /** The currency every figure is in, said once in the corner when the figures leave it out. */
  currency?: string;
}

function ColumnHeads({
  columns,
  hasTotal,
  averagePer,
  isSticky = false,
  isTotalPinned = false,
  currency,
}: ColumnHeadsProps) {
  const sticky = isSticky ? STICKY_HEAD_CLASS : '';
  return (
    <thead>
      <tr>
        {/* Its figures' names say the currency: shown here for the eye alone. */}
        <td
          className={`px-2 pb-0.5 text-left align-bottom text-muted ${isSticky ? STICKY_CORNER_CLASS : ''}`}
        >
          {currency && <span aria-hidden>in {currency}</span>}
        </td>
        {columns.map((column) => (
          <th
            key={column.fullLabel}
            scope="col"
            title={column.fullLabel}
            // Named in full: "Dec 2025 (partial)".
            aria-label={column.fullLabel}
            className={`px-2 text-right leading-tight font-normal whitespace-nowrap text-muted ${sticky}`}
          >
            {column.label}
            {/* A partial Interval is marked here only, quietly, not on every cell beneath it. */}
            {column.isPartial && (
              <>
                {' '}
                <span className="block text-xs">{column.isRunning ? 'to date' : 'partial'}</span>
              </>
            )}
          </th>
        ))}
        {hasTotal && (
          <th
            scope="col"
            data-pin="total"
            className={`px-1 text-right font-normal text-muted ${sticky} ${isSticky ? PIN_TOTAL_HEAD_CLASS : ''} ${isTotalPinned ? `bg-surface ${PIN_TOTAL_CLASS}` : ''}`}
          >
            Total
          </th>
        )}
        {averagePer && (
          <th
            scope="col"
            title={`Per complete ${averagePer}: partial and to-date columns left out`}
            aria-label={`Average per complete ${averagePer}`}
            data-pin="average"
            className={`px-1 text-right leading-tight font-normal whitespace-nowrap text-muted ${sticky} ${isSticky ? PIN_AVERAGE_HEAD_CLASS : ''}`}
          >
            Average <span className="block text-xs">per {averagePer}</span>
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

/**
 * Where nothing falls: one quiet dash for every figure, a cell's, a subtotal's or an Average's,
 * as the design system draws it, `said` in its title and to assistive technology.
 */
function NoValue({ said }: { said: string }) {
  return (
    <span className="text-muted" title={said}>
      <span aria-hidden>—</span>
      <span className="sr-only">{said}</span>
    </span>
  );
}

/** What an empty cell or subtotal says: nothing booked in it. */
const NOTHING_BOOKED = 'Nothing booked';

/**
 * One shaded cell, a link to its Transactions, what its shade says added to its name; outlined,
 * unshaded, where it is not compared; an empty, quiet one where nothing falls.
 */
function HeatCell({ cell, column, label, text, scale }: CellProps) {
  if (!cell)
    return (
      <td className="px-2 text-right">
        <NoValue said={NOTHING_BOOKED} />
      </td>
    );
  const level = cell.level === null ? null : scale[cell.level]!;
  const said = [text.full(cell.value), level?.meaning].filter(Boolean).join(', ');
  const shown = text.compact(cell.value);
  // The name holds the text seen, so asking for it by voice finds the cell (WCAG 2.5.3).
  const seen = said.includes(shown) ? '' : ` (${shown})`;
  return (
    <td className="p-0">
      <Link
        href={cell.href}
        aria-label={`${label}, ${column.fullLabel}: ${said}${seen}`}
        title={said}
        className={`block min-w-12 rounded-md px-2 py-2 pointer-coarse:py-3.5 text-right tabular-nums hover:ring-2 hover:ring-accent ${
          level ? TEXT_CLASS[level.text] : `text-ink-soft ${UNCOMPARED_CLASS}`
        }`}
        style={level ? { backgroundColor: shade(level) } : undefined}
      >
        {shown}
      </Link>
    </td>
  );
}

/** A row's Total, the link to every Transaction behind it; a dash when it has none. */
function RowTotal({ row, text, className }: { row: HeatmapRow; text: Text; className: string }) {
  return (
    <td className={`pl-2 text-right whitespace-nowrap tabular-nums ${className}`}>
      {row.total === null ? (
        <NoValue said={NOTHING_BOOKED} />
      ) : (
        <Link
          href={row.totalHref}
          aria-label={`${row.label}, Total: ${text.full(row.total)}`}
          title={text.full(row.total)}
          // Rows stand close: on a touch screen it grows to clear 24px without reaching the next.
          className={`pointer-coarse:inline-block pointer-coarse:py-2 ${ROW_LINK_CLASS}`}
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
        <NoValue said={none} />
      ) : (
        <Link
          href={row.averageHref}
          aria-label={`${row.label}, average per complete ${per}: ${text.full(row.average)}`}
          title={text.full(row.average)}
          className={`pointer-coarse:inline-block pointer-coarse:py-2 ${ROW_LINK_CLASS}`}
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
      {scale.map((level) => (
        <span
          key={`${level.hue}-${level.mix}`}
          className="h-2 w-3 rounded-sm"
          style={{ backgroundColor: shade(level) }}
        />
      ))}
    </span>
  );
}

/** One entry of the key, its swatch and words wrapping as one. */
const KEY_ITEM_CLASS = 'inline-flex items-center gap-x-2 whitespace-nowrap';

/** A cell left uncompared with its row's average: unshaded, outlined, so it reads as set aside. */
const UNCOMPARED_CLASS = 'ring-1 ring-rule-strong ring-inset';

/** Whether any Category cell is drawn uncompared, so the key says what the outline means. */
const hasUncompared = (map: TreeHeatmap) =>
  map.shading === 'deviation' &&
  map.sections.some((section) =>
    section.groups.some((group) =>
      group.children.some((child) =>
        child.cells.some((cell) => cell !== null && cell.level === null),
      ),
    ),
  );

/** The key's line for the starred columns, after a separator; nothing when none is partial. */
const partialNote = (columns: HeatmapColumn[]) => {
  const key = partialKey(columns);
  return key ? ` · ${key}` : '';
};

/** The key's line for the Average: what it is per, or why there is none. */
function averageNote(map: TreeHeatmap): string {
  if (map.hasNoCompleteInterval) return ` · No average: no complete ${map.interval} in this Period`;
  if (!map.hasAverage) return '';
  return ` · Average: per complete ${map.interval}`;
}

/** The rows whose figure below zero is a loss: their cells take the loss scale (ADR-0047). */
const LOSS_ROWS: ReadonlySet<string> = new Set(['profit', 'netCashFlow']);

/** The one row booked negative by nature: spending, which is no bad news in itself. */
const SPENDING_ROW = 'expense';

/** The Total's place at the right edge: one border spacing in (PIN_TOTAL_CLASS). */
const TOTAL_AT_EDGE = '0.25rem';

/** The first column, held at the left edge once the Card is wide enough to hold both. */
const PIN_LABEL_CLASS =
  '@2xl:sticky @2xl:left-1 @2xl:z-10 @2xl:shadow-[-0.25rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-surface),0_0_0_1px_var(--color-surface)] @2xl:group-data-[before]/scroll:shadow-[-0.25rem_0_0_var(--color-surface),0.1875rem_0_0_var(--color-surface),0.25rem_0_0_var(--color-rule-strong),0_0_0_1px_var(--color-surface)]';

const scaleOfCell = (row: HeatmapRow, cell: HeatmapCell | null): HeatScaleSpec =>
  cell !== null && cell.value < 0 && LOSS_ROWS.has(row.key) ? LOSS_SCALE : CATEGORY_SCALE;

const hasLoss = (map: Heatmap): boolean =>
  map.rows.some((row) => row.cells.some((cell) => scaleOfCell(row, cell) === LOSS_SCALE));

interface HeatmapGridProps {
  map: Heatmap;
  /** The table's accessible name: what it lays out. */
  label: string;
}

/**
 * Rows in their own order, every cell shaded against the largest, a loss in its own hue. Its row
 * names and Totals stay in view while its Intervals scroll; on a Card too narrow for that, the
 * side with more to see fades.
 */
export function HeatmapGrid({ map, label }: HeatmapGridProps) {
  const text = useText(map.isSigned);
  const [edgesRef, edges] = useScrollEdges<HTMLElement>();
  // One Tab stop for the whole table, its cells walked with the arrow keys.
  const [rovingRef, roving] = useRovingLinks(map);
  const hintId = useId();
  const style = {
    '--scroll-fade': scrollFadeMask(edges) ?? 'none',
    '--total-right': TOTAL_AT_EDGE,
  } as CSSProperties;
  return (
    <figure
      ref={edgesRef}
      style={style}
      data-before={edges.before || undefined}
      data-after={edges.after || undefined}
      className="group/scroll relative min-h-0 overflow-x-auto [mask-image:var(--scroll-fade)] @2xl:scroll-px-28 @2xl:[mask-image:none]"
    >
      <p id={hintId} className="sr-only">
        Use the arrow keys to move between figures.
      </p>
      <table
        ref={rovingRef}
        {...roving}
        aria-label={label}
        aria-describedby={hintId}
        className="w-full border-separate border-spacing-1 text-xs"
      >
        <ColumnHeads columns={map.columns} hasTotal={map.hasTotal} isTotalPinned />
        <tbody>
          {map.rows.map((row) => (
            <tr key={row.key}>
              <th
                scope="row"
                title={row.label}
                className={`max-w-40 truncate bg-surface pr-2 text-left font-medium ${PIN_LABEL_CLASS}`}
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
                  scale={scaleOfCell(row, cell)}
                />
              ))}
              {map.hasTotal && (
                <RowTotal
                  row={row}
                  text={text}
                  className={`bg-surface font-semibold ${PIN_TOTAL_CLASS} ${(row.total ?? 0) < 0 && row.key !== SPENDING_ROW ? 'text-negative' : ''}`}
                />
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className={KEY_ITEM_CLASS}>
          <HeatScale />
          Brighter is larger
        </span>
        {hasLoss(map) && (
          <span className={KEY_ITEM_CLASS}>
            <HeatScale scale={LOSS_SCALE} />
            Below zero
          </span>
        )}
        {partialKey(map.columns) && <span>{partialKey(map.columns)}</span>}
      </figcaption>
    </figure>
  );
}

interface TreeHeatmapGridProps {
  map: TreeHeatmap;
  /** The table's own controls (Categories per interval's Interval toggle), beside its key. */
  controls?: ReactNode;
  /** The table's accessible name: what it lays out. */
  label: string;
  isSticky: boolean;
}

/** Rows as their tree: a heading per section, each group's subtotal band over its children. */
export function TreeHeatmapGrid({ map, label, isSticky, controls }: TreeHeatmapGridProps) {
  // The currency said once, in the corner; every cell in the table's one unit.
  const text = useText(map.isSigned, { hasCurrency: false, unit: map.unit });
  const span = map.columns.length + 1 + (map.hasTotal ? 1 : 0) + (map.hasAverage ? 1 : 0);
  // One Tab stop for the whole table, its figures walked with the arrow keys (ADR-0034).
  const [rovingRef, roving] = useRovingLinks(map);
  const hintId = useId();
  const [edgesRef, edges] = useScrollEdges<HTMLElement>();
  const [pinRef, pinStyle] = usePinnedColumns<HTMLElement>(map);
  // Back from a Drill-down, the table opens scrolled where it was, its figure focused again.
  const placeRef = useReturnPlace<HTMLElement>();
  const figureRef = useCallback(
    (box: HTMLElement | null) => {
      edgesRef(box);
      pinRef(box);
      placeRef(box);
    },
    [edgesRef, pinRef, placeRef],
  );
  return (
    <figure
      className={`grid grid-cols-1 gap-x-6 gap-y-2 @3xl:grid-cols-[minmax(0,1fr)_auto] ${
        controls
          ? 'grid-rows-[auto_auto_minmax(0,1fr)] @3xl:grid-rows-[auto_minmax(0,1fr)]'
          : 'grid-rows-[auto_minmax(0,1fr)]'
      } ${
        isSticky
          ? // As tall as the window leaves under the page's header (measured per layout), the key
            // included, so the page itself never scrolls.
            'max-h-[calc(100dvh-14.5rem)] min-h-64 md:max-h-[calc(100dvh-12rem)]'
          : 'min-h-0'
      }`}
    >
      {/* The key, read first (the figure's caption, so its first child); the table's controls
          at the end of its row, or under it on a narrow tile. */}
      <TreeKey map={map} />
      {controls && <div className="justify-self-start @3xl:justify-self-end">{controls}</div>}
      <div
        ref={figureRef}
        style={pinStyle}
        data-testid="heatmap-scroll"
        data-before={edges.before || undefined}
        data-after={edges.after || undefined}
        // Positioned, so the text kept for assistive technology in its far columns scrolls inside
        // it, not out across the page.
        className={`group/scroll relative col-span-full min-h-0 ${
          isSticky
            ? // Scrolling both ways inside itself, filling what the key leaves, so its head and
              // edge columns can stick; a figure focused by the arrows scrolls clear of them.
              // Narrow, where nothing is pinned at the right, that edge fades while more lies past.
              'scroll-pt-9 scroll-pl-34 overflow-auto sm:scroll-pl-50 @2xl:scroll-pr-(--pinned-width) @max-2xl:data-[after]:[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)]'
            : 'overflow-x-auto'
        }`}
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
            currency={BASE_CURRENCY}
          />
          {map.sections.map((section) => (
            <tbody key={section.label}>
              <SectionHeading
                section={headline(section)}
                span={span}
                isSticky={isSticky}
                text={text}
              />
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
                  scale={map.shading === 'deviation' ? DEVIATION_SCALE : CATEGORY_SCALE}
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
      </div>
    </figure>
  );
}

/**
 * The tree heatmap's key, above the table and outside its scrolling box, so it is read first and
 * never scrolls away: what the band and each scale mean, then the notes on the columns.
 */
function TreeKey({ map }: { map: TreeHeatmap }) {
  return (
    <figcaption className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 self-center text-xs text-muted">
      <span className="h-2 w-5 rounded-sm bg-sunken ring-1 ring-rule" aria-hidden />
      Group subtotal
      {map.shading === 'deviation' ? (
        <>
          <span className="ml-2">Category against its own average:</span>
          {/* Kept whole, so the scale never wraps away from the words at its ends. */}
          <span className={KEY_ITEM_CLASS}>
            below
            <HeatScale scale={DEVIATION_SCALE} />
            above
          </span>
        </>
      ) : (
        <>
          <span className="ml-2">
            <HeatScale />
          </span>
          Category: brighter is larger within its type
        </>
      )}
      {hasUncompared(map) && (
        <span className={`ml-2 ${KEY_ITEM_CLASS}`}>
          <span className={`h-2 w-3 rounded-sm ${UNCOMPARED_CLASS}`} aria-hidden />
          not compared (partial {map.interval}, or no average)
        </span>
      )}
      {map.unclassified && (
        <>
          <span className="ml-2">
            <HeatScale scale={UNCLASSIFIED_SCALE} />
          </span>
          Unclassified: brighter is larger
        </>
      )}
      {partialNote(map.columns)}
      {map.emptyRunning && ` · ${map.emptyRunning.fullLabel}: nothing booked yet`}
      {averageNote(map)}
    </figcaption>
  );
}

interface GroupRowsProps extends RowColumnsProps {
  group: TreeHeatmapGroup;
  /** The scale its Categories are shaded on. */
  scale: HeatScaleSpec;
}

/**
 * A group's subtotal as a sunken band of plain bold figures, so it never outweighs what it adds
 * up, then its Categories on a tree line, each named in full for assistive technology.
 */
function GroupRows({ group, scale, ...rest }: GroupRowsProps) {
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
              className="rounded-md px-2 py-1.5 text-right font-semibold tabular-nums"
            >
              {cell === null ? (
                <NoValue said={NOTHING_BOOKED} />
              ) : (
                <Link
                  href={cell.href}
                  aria-label={`${subtotal.label}, ${column.fullLabel}: ${text.full(cell.value)}`}
                  title={text.full(cell.value)}
                  // Rows stand close: on a touch screen it grows to clear 24px, as a Total does.
                  className={`pointer-coarse:inline-block pointer-coarse:py-2 ${ROW_LINK_CLASS}`}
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
            className={`text-sm font-semibold ${hasAverage ? '' : 'rounded-r-md pr-2'} ${isSticky ? `${PIN_TOTAL_CLASS} @2xl:bg-sunken` : ''}`}
          />
        )}
        {hasAverage && (
          <RowAverage
            row={subtotal}
            text={text}
            per={per}
            className={`rounded-r-md pr-2 text-sm font-semibold ${isSticky ? `${PIN_AVERAGE_CLASS} @2xl:bg-sunken` : ''}`}
          />
        )}
      </tr>
      {children.map((child, i) => (
        <ChildRow
          key={child.key}
          row={child}
          parent={subtotal.label}
          isLast={i === children.length - 1}
          scale={scale}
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
      {hasTotal && (
        <RowTotal
          row={row}
          text={text}
          className={`text-ink-soft ${isSticky ? `${PIN_TOTAL_CLASS} @2xl:bg-surface` : ''}`}
        />
      )}
      {hasAverage && (
        <RowAverage
          row={row}
          text={text}
          per={per}
          className={`text-ink-soft ${isSticky ? `${PIN_AVERAGE_CLASS} @2xl:bg-surface` : ''}`}
        />
      )}
    </tr>
  );
}

/**
 * What a section's heading says: its name, with its total and average when it has them (a type
 * does; Unclassified, whose rows carry its figures, does not).
 */
type SectionHeadline = Pick<TreeHeatmapSection, 'label'> &
  Partial<Pick<TreeHeatmapSection, 'total' | 'average'>>;

/**
 * A type's headline: its name, with its total and average only when it holds more than one
 * group. With one, its group's subtotal band, just beneath, already says both.
 */
const headline = (section: TreeHeatmapSection): SectionHeadline =>
  section.groups.length > 1 ? section : { label: section.label };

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
        {/* Whole francs, as the Totals beneath; said aloud in full, its separators too: */}
        {/* "Income, total CHF 100'700.00, CHF 7'850.00 on average". */}
        <span className={isSticky ? 'sticky left-1' : ''}>
          {label}
          {total !== null && (
            <span className="ml-2 tabular-nums">
              <span className="sr-only">, total {text.full(total)}</span>
              <span aria-hidden>{text.whole(total)}</span>
            </span>
          )}
          {average !== null && (
            <span className="ml-2 tabular-nums">
              <span aria-hidden>· {text.whole(average)} on average</span>
              <span className="sr-only">, {text.full(average)} on average</span>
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
