'use client';

import { ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { gradientFill, RampGradient, useRampGradientIds } from '@/components/ramp-gradient';
import { useFormatter } from '@/components/formatter-provider';
import { RAMP_FILLS, type RampFill } from '@/lib/color/ramp-fills';
import type { FlowPoint } from '@/lib/reporting/line-flow';
import { intervalLabel, isDayKey } from '@/lib/reporting/interval-label';
import { flowSeriesAt, type FlowSeries } from '@/lib/reporting/line-flow';
import { scaleOf, type Scale } from '@/lib/reporting/plot-scale';
import { valueAxisOf } from '@/lib/reporting/value-axis';
import { pathThrough, type Spot } from '@/lib/reporting/smooth-path';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from './chart-tooltip';
import { useMoney } from './marks';
import { PlotControl } from './plot-control';
import { PLOT_FIGURES_ATTRIBUTE, usePlotPointer } from './use-plot-pointer';

/**
 * A line flow's mark (docs/design-system/charts.md, "Charts"; GLOSSARY: Card): two overlapping areas,
 * income and expense, each a ramp gradient under its flat line running straight through every
 * point, so a salary shows as the step it is (ADR-0047), and the gap between them is the Profit.
 * Round values are ruled across and written at the left. Each series is one path, whatever the number of points; only the hovered or focused
 * point draws more: a crosshair, its dots and its figures, Income and Expense each a link to
 * its column's Drill-down. A segment reaching a partial point is dashed and that point's dots
 * are hollow. Amounts in minor units, shown in the Base currency.
 */

type Money = (minor: number) => string;

type Series = FlowSeries;

interface SeriesTone {
  label: string;
  /** The area's gradient. */
  fill: RampFill;
  /** The flat line; its dot's outline, and its fill once full; its legend swatch. */
  stroke: string;
  dot: string;
  swatch: string;
}

const SERIES: Record<Series, SeriesTone> = {
  income: {
    label: 'Income',
    fill: RAMP_FILLS.incomeArea,
    stroke: 'stroke-ramp-1',
    dot: 'border-ramp-1 bg-ramp-1',
    swatch: 'bg-ramp-1',
  },
  expense: {
    label: 'Expense',
    fill: RAMP_FILLS.expenseArea,
    stroke: 'stroke-ramp-4',
    dot: 'border-ramp-4 bg-ramp-4',
    swatch: 'bg-ramp-4',
  },
};

const SERIES_ORDER: readonly Series[] = ['income', 'expense'];

const HREF_OF: Record<Series, (point: FlowPoint) => string> = {
  income: (point) => point.incomeHref,
  expense: (point) => point.expenseHref,
};

/** A run of the line drawn one way: solid between full points, dashed into a partial one. */
interface Run {
  from: number;
  to: number;
  isDashed: boolean;
}

/** The line's runs: a segment is dashed when either of its ends is partial. */
function runsOf(points: readonly FlowPoint[]): Run[] {
  return points.slice(1).reduce<Run[]>((runs, point, i) => {
    const isDashed = point.isPartial || points[i]!.isPartial;
    const last = runs.at(-1);
    if (last && last.isDashed === isDashed) {
      return [...runs.slice(0, -1), { ...last, to: i + 1 }];
    }
    return [...runs, { from: i, to: i + 1, isDashed }];
  }, []);
}

/** Where a series' points sit. */
const spotsOf = (values: readonly number[], scale: Scale): Spot[] =>
  values.map((value, i) => ({ x: scale.x(i), y: scale.y(value) }));

interface PlotProps {
  points: FlowPoint[];
  scale: Scale;
}

/** The two areas (expense under income, so the lighter income line reads on top), and their lines. */
function FlowPlot({ points, scale }: PlotProps) {
  const idOf = useRampGradientIds();
  const runs = runsOf(points);
  const last = points.length - 1;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      aria-hidden
    >
      <defs>
        {SERIES_ORDER.map((series) => (
          <RampGradient key={series} id={idOf(series)} fill={SERIES[series].fill} />
        ))}
      </defs>
      {[...SERIES_ORDER].reverse().map((series) => {
        const spots = spotsOf(
          points.map((point) => point[series]),
          scale,
        );
        const zero = scale.y(0);
        return (
          <g key={series}>
            {points.length > 1 && (
              <path
                d={`${pathThrough(spots, 0, last)} L${scale.x(last)},${zero} L${scale.x(0)},${zero} Z`}
                fill={gradientFill(idOf(series))}
              />
            )}
            {runs.map((run) => (
              <path
                key={run.from}
                d={pathThrough(spots, run.from, run.to)}
                fill="none"
                className={SERIES[series].stroke}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeDasharray={run.isDashed ? '4 3' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        );
      })}
      <line
        x1={0}
        x2={100}
        y1={scale.y(0)}
        y2={scale.y(0)}
        className="stroke-rule-strong"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** The round values ruled across the plot, zero apart: it has the plot's own line. */
const ticksOf = (values: readonly number[]): number[] => {
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  return valueAxisOf(values).ticks.filter((tick) => tick !== 0 && tick >= low && tick <= high);
};

/** Each tick's hairline, its value written in the gutter at the plot's left. */
function PlotTicks({ ticks, scale }: { ticks: readonly number[]; scale: Scale }) {
  const fmt = useFormatter();
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden data-testid="plot-ticks">
      {[0, ...ticks].map((tick) => (
        <div
          key={tick}
          className={`absolute inset-x-0 ${tick === 0 ? '' : 'border-t border-rule'}`}
          style={{ top: `${scale.y(tick)}%` }}
        >
          <span className="absolute right-full mr-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted tabular-nums">
            {fmt.amount(tick, { isWhole: true })}
          </span>
        </div>
      ))}
    </div>
  );
}

/** A figure of a point: what came in or went out (opening its column's Drill-down), or kept. */
interface PointFigure {
  label: string;
  value: string;
  href: string | null;
}

/**
 * What a point says: what came in, what went out and the Profit, through it when the points
 * are running totals.
 */
function pointFigures(point: FlowPoint, money: Money): PointFigure[] {
  return [
    { label: SERIES.income.label, value: money(point.income), href: point.incomeHref },
    { label: SERIES.expense.label, value: money(point.expense), href: point.expenseHref },
    { label: 'Profit', value: money(point.income - point.expense), href: null },
  ];
}

interface ActivePointProps {
  point: FlowPoint;
  index: number;
  scale: Scale;
}

/** The active point's marks: a crosshair and a dot on each line (hollow while partial). */
function ActivePoint({ point, index, scale }: ActivePointProps) {
  const x = scale.x(index);
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <span
        className="absolute top-0 bottom-0 w-px -translate-x-1/2 bg-rule-strong"
        style={{ left: `${x}%` }}
      />
      {SERIES_ORDER.map((series) => (
        <span
          key={series}
          className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ring-2 ring-surface ${SERIES[series].dot} ${point.isPartial ? 'bg-surface!' : ''}`}
          style={{ left: `${x}%`, top: `${scale.y(point[series])}%` }}
        />
      ))}
    </div>
  );
}

interface PointTooltipProps extends ActivePointProps {
  money: Money;
  isTappable: boolean;
}

/**
 * The active point's figures, on a plate beside the crosshair. They follow a mouse, which
 * opens a column by clicking its area, so they let its clicks through; a tap or the keyboard
 * reaches their links.
 */
function PointTooltip({ point, index, scale, money, isTappable }: PointTooltipProps) {
  const x = scale.x(index);
  const name = intervalLabel(point);
  return (
    <div
      className={`${CHART_TOOLTIP_CLASS} ${tooltipSideClass(x)} ${isTappable ? '' : 'pointer-events-none'}`}
      style={{ left: `${x}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{name}</p>
      <dl
        {...{ [PLOT_FIGURES_ATTRIBUTE]: '' }}
        className="mt-1 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5"
      >
        {pointFigures(point, money).map((figure) => (
          <div key={figure.label} className="contents">
            <dt className="text-muted">{figure.label}</dt>
            <dd className="text-right whitespace-nowrap text-ink tabular-nums">
              {figure.href ? (
                <Link
                  href={figure.href}
                  aria-label={`${figure.label}, ${name}: ${figure.value}`}
                  className={`rounded-sm ${ROW_LINK_CLASS}`}
                >
                  {figure.value}
                </Link>
              ) : (
                figure.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * A swatch per series, naming each area; given the last point, each with where its line ends,
 * the stretch's total ("Income CHF 94'370"), so the totals read without hovering.
 */
export function FlowSwatches({ className = '', last }: { className?: string; last?: FlowPoint }) {
  const money = useMoney();
  return (
    <span className={`flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted ${className}`}>
      {SERIES_ORDER.map((series) => (
        <span key={series} className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-sm ${SERIES[series].swatch}`} aria-hidden />
          <span>{SERIES[series].label}</span>
          {last && <span className="text-ink tabular-nums">{money(last[series])}</span>}
        </span>
      ))}
    </span>
  );
}

/** The first and last point under the plot, and, unless drawn elsewhere, the swatches. */
function FlowLegend({ points, hasSwatches }: { points: FlowPoint[]; hasSwatches: boolean }) {
  return (
    <>
      <div className="mt-3 mr-2 ml-14 flex justify-between text-xs text-muted" aria-hidden>
        <span>{intervalLabel(points[0]!)}</span>
        {points.length > 1 && <span>{intervalLabel(points.at(-1)!)}</span>}
      </div>
      {hasSwatches && (
        <figcaption className="mt-2">
          <FlowSwatches />
        </figcaption>
      )}
    </>
  );
}

interface FlowAreasProps {
  points: FlowPoint[];
  /** The swatches are drawn elsewhere (in the card's header), so not under the plot. */
  hasLegendElsewhere?: boolean;
}

/**
 * Income and expense as two overlapping areas. The plot is one focusable control: the pointer
 * or the arrow keys pick a point, which shows its figures; a click opens the Drill-down of the
 * area under the pointer, and Enter moves to the figures' links, one per column, each summing
 * to its point (`usePlotPointer`).
 */
export function FlowAreas({ points: read, hasLegendElsewhere = false }: FlowAreasProps) {
  const fmt = useFormatter();
  // A day is a full date, written as Settings asks; a month, a quarter or a year keeps its name.
  const points = read.map((point) =>
    point.key !== null && isDayKey(point.key) ? { ...point, label: fmt.date(point.key) } : point,
  );
  const money = useMoney();
  const values = points.flatMap((point) => [point.income, point.expense]);
  const scale = scaleOf(points.length, values);
  const pointer = usePlotPointer(points.length, (index, height) => {
    const picked = points[index]!;
    return HREF_OF[flowSeriesAt(height, picked, scale)](picked);
  });
  if (points.length === 0) return null;
  const { active } = pointer;
  const point = active === null ? null : (points[active] ?? null);
  const first = intervalLabel(points[0]!);
  const last = intervalLabel(points.at(-1)!);

  return (
    // From `xl` up the card's height is set by the Card beside it, and the plot takes what its facts leave.
    <figure className="flex flex-col xl:flex-1">
      <div
        className="relative mt-2 mr-2 ml-14 h-48 xl:h-auto xl:min-h-24 xl:flex-1"
        onBlur={pointer.onBlur}
      >
        <PlotTicks ticks={ticksOf(values)} scale={scale} />
        <FlowPlot points={points} scale={scale} />
        {point && <ActivePoint point={point} index={active!} scale={scale} />}
        <PlotControl
          pointer={pointer}
          label={`Income and expense, ${points.length} points from ${first} to ${last}. Arrow keys pick a point, Enter moves to its Income and Expense Transactions.`}
          announcement={
            point &&
            `${intervalLabel(point)}: ${pointFigures(point, money)
              .map((figure) => `${figure.label} ${figure.value}`)
              .join(', ')}`
          }
        />
        {point && (
          <PointTooltip
            point={point}
            index={active!}
            scale={scale}
            money={money}
            isTappable={pointer.isTappable}
          />
        )}
      </div>
      <FlowLegend points={points} hasSwatches={!hasLegendElsewhere} />
    </figure>
  );
}
