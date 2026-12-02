'use client';

import Link from 'next/link';
import type { MouseEvent } from 'react';
import { averageProfitOf } from '@/lib/reporting/bars-flow';
import type { IntervalPair } from '@/lib/reporting/card';
import { compactValue } from '@/lib/reporting/heatmap';
import { intervalLabel } from '@/lib/reporting/interval-label';
import { valueAxisOf, type ValueAxis } from '@/lib/reporting/value-axis';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from './chart-tooltip';
import { FlowSwatches } from './flow-areas';
import { shortLabel, useMoney } from './marks';
import { useTapToShow } from './use-plot-pointer';

/**
 * A bars flow's mark (docs/design-system.md, "Charts"; ADR-0022): an Income bar (`ramp-1`) and
 * an Expense bar (`ramp-4`) side by side per Interval, on one shared scale over a zero line. A
 * partial Interval (cut short at the Period's start, or still running) is hatched; a side that
 * nets the wrong way drops below zero in translucent `negative`, never clamped. Hovering with
 * a mouse, focusing from the keyboard or tapping a pair shows its figures; each bar opens its
 * Drill-down (on a touch screen, the first tap shows the figures and the second opens it: the
 * mouse and focus events a tap also fires pick nothing). With a value axis (Analytics' Income and
 * expense per interval), the scale runs between round ticks labelled on the left, each a faint
 * gridline across the plot, and the average Profit of the complete Intervals is a dashed line
 * across it, its amount in the legend. Amounts in minor units.
 */

type Side = 'income' | 'expense';

const SIDES: readonly Side[] = ['income', 'expense'];

const SIDE: Record<Side, { label: string; fill: string; href: 'incomeHref' | 'expenseHref' }> = {
  income: { label: 'Income', fill: 'bg-ramp-1', href: 'incomeHref' },
  expense: { label: 'Expense', fill: 'bg-ramp-4', href: 'expenseHref' },
};

/** How many Interval labels fit under the plot: fewer on a narrow card. */
const LABELS_NARROW = 4;
const LABELS_WIDE = 8;

/** Every `step`-th label is drawn, so `limit` of them at most; the first always. */
const labelStep = (count: number, limit: number): number => Math.max(1, Math.ceil(count / limit));

/** The shared scale: where the zero line sits, and how tall a value is, both in % of the plot. */
interface BarScale {
  zeroTop: number;
  height: (value: number) => number;
}

const valuesOf = (intervals: readonly IntervalPair[]): number[] =>
  intervals.flatMap((pair) => [pair.income, pair.expense]);

/** The scale from `min` to `max`, zero between them or at an end. */
function barScaleOf(min: number, max: number): BarScale {
  const range = Math.max(1, max - min);
  return { zeroTop: (max / range) * 100, height: (value) => (Math.abs(value) / range) * 100 };
}

/** The scale fitting every value and zero, edge to edge. */
function fittedScaleOf(intervals: readonly IntervalPair[]): BarScale {
  const values = valuesOf(intervals);
  return barScaleOf(Math.min(0, ...values), Math.max(0, ...values));
}

/** The average Profit's line across the plot, under the bars' pointer events. */
function AverageLine({ top }: { top: number }) {
  return (
    <span
      aria-hidden
      data-testid="average-profit-line"
      className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-ink-soft"
      style={{ top: `${top}%` }}
    />
  );
}

/** The average line's legend entry: a dashed swatch, then its amount. */
function AverageSwatch({ value, money }: { value: number; money: (minor: number) => string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <span aria-hidden className="w-3 border-t-2 border-dashed border-ink-soft" />
      Average profit <span className="text-ink tabular-nums">{money(value)}</span>
    </span>
  );
}

/** Where a tick sits down the plot, in %. */
const tickTop = (axis: ValueAxis, tick: number): number =>
  ((axis.max - tick) / Math.max(1, axis.max - axis.min)) * 100;

/** The axis column's width, and the Interval labels' indent past it and its gap (`gap-2`). */
const AXIS_WIDTH_CLASS = 'w-10';
const AXIS_INDENT_CLASS = 'pl-12';

/** The value axis' labels, whole francs in thousands from 1000, beside the plot's height. */
function ValueAxisLabels({ axis }: { axis: ValueAxis }) {
  return (
    <div aria-hidden className={`h-52 shrink-0 pt-14 ${AXIS_WIDTH_CLASS}`}>
      <div className="relative h-full">
        {axis.ticks.map((tick) => (
          <span
            key={tick}
            className="absolute right-0 -translate-y-1/2 text-xs text-muted tabular-nums"
            style={{ top: `${tickTop(axis, tick)}%` }}
          >
            {compactValue(tick, 'sum', true)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A faint gridline per tick but zero, which keeps its stronger line. */
function Gridlines({ axis }: { axis: ValueAxis }) {
  return axis.ticks
    .filter((tick) => tick !== 0)
    .map((tick) => (
      <span
        key={tick}
        aria-hidden
        className="absolute inset-x-0 border-t border-rule"
        style={{ top: `${tickTop(axis, tick)}%` }}
      />
    ));
}

interface BarProps {
  pair: IntervalPair;
  side: Side;
  scale: BarScale;
  money: (minor: number) => string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/** One side's bar, the whole height of the plot its link, so a small bar is easy to reach. */
function Bar({ pair, side, scale, money, onClick }: BarProps) {
  const value = pair[side];
  const isBelowZero = value < 0;
  const height = scale.height(value);
  const { label, fill, href } = SIDE[side];
  return (
    <Link
      href={pair[href]}
      onClick={onClick}
      aria-label={`${intervalLabel(pair)}, ${label}: ${money(value)}`}
      className="group/bar relative h-full min-w-0 flex-1 rounded-sm"
    >
      {value !== 0 && (
        <span
          data-partial={pair.isPartial || undefined}
          className={`absolute inset-x-0 overflow-hidden group-hover/bar:opacity-80 ${
            isBelowZero ? 'rounded-b-sm bg-negative/50' : `rounded-t-sm ${fill}`
          }`}
          style={{
            height: `max(2px, ${height}%)`,
            ...(isBelowZero ? { top: `${scale.zeroTop}%` } : { bottom: `${100 - scale.zeroTop}%` }),
          }}
        >
          {/* Hatched over its own colour, so a partial bar still reads as its side. */}
          {pair.isPartial && <span className="absolute inset-0 bg-hatch opacity-60" />}
        </span>
      )}
    </Link>
  );
}

interface PairTooltipProps {
  pair: IntervalPair;
  /** The picked pair's place among the `count` pairs. */
  index: number;
  count: number;
  money: (minor: number) => string;
}

/** The active pair's figures, on a plate above it, kept inside the plot. */
function PairTooltip({ pair, index, count, money }: PairTooltipProps) {
  const center = ((index + 0.5) / count) * 100;
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(center)}`}
      style={{ left: `${center}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{intervalLabel(pair)}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5">
        {SIDES.map((s) => (
          <div key={s} className="contents">
            <dt className="text-muted">{SIDE[s].label}</dt>
            <dd className="text-right text-ink tabular-nums">{money(pair[s])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The Interval labels under the plot, thinning out on a narrow card. */
function IntervalLabels({
  intervals,
  hasValueAxis,
}: {
  intervals: readonly IntervalPair[];
  hasValueAxis: boolean;
}) {
  const narrow = labelStep(intervals.length, LABELS_NARROW);
  const wide = labelStep(intervals.length, LABELS_WIDE);
  const indent = hasValueAxis ? AXIS_INDENT_CLASS : '';
  return (
    <div className={`mt-2 flex gap-1 text-xs text-muted @xs:gap-2 ${indent}`} aria-hidden>
      {intervals.map((pair, i) => {
        const visibility =
          i % wide !== 0 ? 'invisible' : i % narrow !== 0 ? 'invisible @md:visible' : '';
        return (
          <span
            key={pair.key ?? pair.label}
            className={`min-w-0 flex-1 truncate text-center ${visibility}`}
          >
            {shortLabel(pair.label)}
          </span>
        );
      })}
    </div>
  );
}

interface GroupedBarsProps {
  intervals: IntervalPair[];
  /** Labelled round ticks on the left, with a gridline each. */
  hasValueAxis?: boolean;
}

/** Income and expense per Interval as grouped bars, with a muted legend naming each side. */
export function GroupedBars({ intervals, hasValueAxis = false }: GroupedBarsProps) {
  const money = useMoney();
  // The average line belongs to the value axis, so the axis reaches it even when it dips below zero.
  const average = hasValueAxis ? averageProfitOf(intervals) : null;
  const axis = hasValueAxis
    ? valueAxisOf([...valuesOf(intervals), ...(average === null ? [] : [average])])
    : null;
  const scale = axis ? barScaleOf(axis.min, axis.max) : fittedScaleOf(intervals);
  const { active, chartProps, itemProps, linkClick } = useTapToShow();

  return (
    <figure>
      <div className="flex gap-2">
        {axis && <ValueAxisLabels axis={axis} />}
        <div className="relative h-52 min-w-0 flex-1 pt-14" {...chartProps}>
          <div className="relative flex h-full gap-1 @xs:gap-2">
            {axis && <Gridlines axis={axis} />}
            <span
              aria-hidden
              className="absolute inset-x-0 border-t border-rule-strong"
              style={{ top: `${scale.zeroTop}%` }}
            />
            {axis && average !== null && <AverageLine top={tickTop(axis, average)} />}
            {intervals.map((pair, i) => (
              <div
                key={pair.key ?? pair.label}
                role="group"
                aria-label={intervalLabel(pair)}
                className="relative flex h-full min-w-0 flex-1 gap-0.5"
                {...itemProps(i)}
              >
                {SIDES.map((side) => (
                  <Bar
                    key={side}
                    pair={pair}
                    side={side}
                    scale={scale}
                    money={money}
                    onClick={linkClick(i)}
                  />
                ))}
              </div>
            ))}
          </div>
          {active !== null && intervals[active] && (
            <PairTooltip
              pair={intervals[active]}
              index={active}
              count={intervals.length}
              money={money}
            />
          )}
        </div>
      </div>
      <IntervalLabels intervals={intervals} hasValueAxis={axis !== null} />
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <FlowSwatches />
        {average !== null && <AverageSwatch value={average} money={money} />}
      </figcaption>
    </figure>
  );
}
