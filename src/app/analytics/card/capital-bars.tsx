'use client';

import Link from 'next/link';
import { ScaleLine, useRovingBars } from '@/components/interval-bars-parts';
import type {
  CapitalDirection,
  CapitalFigure,
  CapitalInterval,
  CapitalSeries,
} from '@/lib/analytics/cards';
import { axisLabels } from '@/lib/reporting/axis-labels';
import { isIntervalLabelled } from '@/lib/reporting/interval-bars';
import { intervalLabel } from '@/lib/reporting/interval-label';
import { stackedBars, type StackedBar } from '@/lib/reporting/stacked-bars';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from './chart-tooltip';
import { useMoney } from './marks';
import { useTapToShow } from './use-plot-pointer';

/**
 * Capital movements' bars (docs/design-system/charts.md, "Capital movements"): one per Interval,
 * money out stacked by Category above a `rule-strong` zero line and money in below it, a Category
 * in one step of the ramp both ways. Each segment opens its Transactions; hovering, focusing or tapping one
 * shows its Interval's amounts on a plate. The segments take Tab once and the arrow keys walk
 * them (ADR-0034). A partial Interval is hatched.
 */

const DIRECTION_LABELS: Record<CapitalDirection, string> = { out: 'Money out', in: 'Money in' };

/** Money out leads, on the plate as in the list. */
const DIRECTIONS: readonly CapitalDirection[] = ['out', 'in'];

/** Fine `surface` stripes over a partial Interval's fill. */
const PARTIAL_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(135deg, var(--color-surface) 0 2px, transparent 2px 5px)',
};

/** The thinnest a segment is drawn: a small amount beside a large one can still be pointed at. */
const MIN_SEGMENT_HEIGHT = 2;

/** One flat step of the ramp per named Category, `ramp-1` for the largest, as on the rings. */
const RAMP = [
  'var(--color-ramp-1)',
  'var(--color-ramp-2)',
  'var(--color-ramp-3)',
  'var(--color-ramp-4)',
  'var(--color-ramp-5)',
] as const;

/** A Category's swatch and segment colour; "Other" is `rule-strong`, as on the rings. */
export const capitalColor = ({ slot }: Pick<CapitalSeries, 'slot'>): string =>
  (slot === null ? undefined : RAMP[slot]) ?? 'var(--color-rule-strong)';

/** A Category in one direction: what the stack draws as one series. */
interface DirectedSeries {
  id: string;
  label: string;
  color: string;
  direction: CapitalDirection;
  /** Signed as booked: money out negative, which the stack draws up. */
  intervals: { valueMinor: number; figure: CapitalFigure }[];
}

type Bar = StackedBar<DirectedSeries['intervals'][number]>;

function directedSeries(series: readonly CapitalSeries[]): DirectedSeries[] {
  return DIRECTIONS.flatMap((direction) =>
    series.flatMap((item): DirectedSeries[] => {
      const flow = item[direction];
      if (!flow) return [];
      const sign = direction === 'out' ? -1 : 1;
      return [
        {
          id: `${item.key}-${direction}`,
          label: item.label,
          color: capitalColor(item),
          direction,
          intervals: flow.cells.map((figure) => ({ valueMinor: sign * figure.value, figure })),
        },
      ];
    }),
  );
}

interface CapitalBarsProps {
  intervals: readonly CapitalInterval[];
  series: readonly CapitalSeries[];
}

export function CapitalBars({ intervals, series }: CapitalBarsProps) {
  const money = useMoney();
  const directed = directedSeries(series);
  const byId = new Map(directed.map((item) => [item.id, item]));
  const { zeroTop, topMinor, bars } = stackedBars('capital', directed);
  const { active, chartProps, itemProps, linkClick } = useTapToShow();
  // The arrow keys walk every segment, so each has its place among all of them.
  const firstOf = bars.map((_, i) =>
    bars.slice(0, i).reduce((count, bar) => count + bar.segments.length, 0),
  );
  const segmentCount = bars.reduce((count, bar) => count + bar.segments.length, 0);
  const { rowProps, barProps } = useRovingBars(segmentCount);
  const labels = axisLabels(intervals, isIntervalLabelled);

  return (
    <figure aria-label="Capital by Interval">
      <figcaption className="sr-only">Use the arrow keys to move between amounts.</figcaption>
      <div className="relative h-56 pt-5" {...chartProps}>
        <div className="relative flex h-full gap-1" {...rowProps}>
          {topMinor > 0 && <ScaleLine label={money(topMinor)} />}
          <span
            aria-hidden
            className="absolute inset-x-0 border-t border-rule-strong"
            style={{ top: `${zeroTop}%` }}
          />
          {bars.map((bar, i) => (
            <div
              key={intervals[i]!.key}
              className="relative h-full min-w-0 flex-1"
              {...itemProps(i)}
            >
              {bar.segments.map((segment, s) => {
                const item = byId.get(segment.id)!;
                const { value, href } = item.intervals[i]!.figure;
                return (
                  <Link
                    key={segment.id}
                    href={href}
                    onClick={linkClick(i)}
                    {...barProps(firstOf[i]! + s)}
                    aria-label={`${intervalLabel(intervals[i]!)}, ${DIRECTION_LABELS[item.direction]}, ${item.label}: ${money(value)}`}
                    className="absolute inset-x-0 hover:opacity-80"
                    style={{
                      top: `${segment.top}%`,
                      height: `${segment.height}%`,
                      minHeight: MIN_SEGMENT_HEIGHT,
                      backgroundColor: item.color,
                      ...(intervals[i]!.isPartial ? PARTIAL_STYLE : {}),
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
        {active !== null && bars[active] && bars[active].segments.length > 0 && (
          <IntervalPlate
            bar={bars[active]}
            interval={intervals[active]!}
            seriesOf={(id) => byId.get(id)!}
            left={((active + 0.5) / bars.length) * 100}
          />
        )}
      </div>
      <div aria-hidden className="mt-2 flex gap-1 text-xs text-muted">
        {intervals.map((interval, i) => (
          <span
            key={interval.key}
            className={`min-w-0 flex-1 text-center whitespace-nowrap ${labels[i] ? '' : 'invisible'}`}
          >
            {labels[i] || '·'}
          </span>
        ))}
      </div>
    </figure>
  );
}

interface IntervalPlateProps {
  bar: Bar;
  interval: CapitalInterval;
  seriesOf: (id: string) => DirectedSeries;
  /** Where its bar stands, in % of the plot's width. */
  left: number;
}

/** The picked Interval's amounts, money out then money in, on the bars' plate. */
function IntervalPlate({ bar, interval, seriesOf, left }: IntervalPlateProps) {
  const money = useMoney();
  const parts = bar.segments.map(({ id, valueMinor }) => ({ ...seriesOf(id), valueMinor }));
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(left)}`}
      style={{ left: `${left}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{intervalLabel(interval)}</p>
      {DIRECTIONS.map((direction) => {
        const moved = parts.filter((part) => part.direction === direction);
        if (moved.length === 0) return null;
        return (
          <div key={direction} className="mt-1.5">
            <p className="text-muted">{DIRECTION_LABELS[direction]}</p>
            <ul className="flex flex-col gap-0.5">
              {moved.map((part) => (
                <li key={part.id} className="flex items-center gap-2 whitespace-nowrap">
                  <span
                    className="size-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: part.color }}
                  />
                  <span className="flex-1 text-ink">{part.label}</span>
                  <span className="text-ink tabular-nums">{money(Math.abs(part.valueMinor))}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
