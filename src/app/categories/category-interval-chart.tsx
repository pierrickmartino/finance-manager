'use client';

import Link from 'next/link';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from '@/app/analytics/card/chart-tooltip';
import { shortLabel } from '@/app/analytics/card/marks';
import { useTapToShow } from '@/app/analytics/card/use-plot-pointer';
import { useFormatter } from '@/components/formatter-provider';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { CategoryGroupType, CategoryTotalInterval } from '@/server/services/categories';
import { categoryTransactionsHref } from './category-links';
import { isIntervalLabelled } from '@/app/payees/interval-bars';
import { intervalName, intervalNoun } from '@/app/payees/interval-scale';
import { stackedBars, type StackedBar } from './stacked-bars';

/**
 * A Category group's net by Interval over the Categories page's Period (docs/design-system.md,
 * "Charts"): one bar per Interval, stacked by the group's Categories in their series colours
 * over a `rule-strong` zero line, in the group's direction (`stackedBars`). With one Category in
 * focus, the others fade and each bar opens that Category's Transactions in the Interval. A partial
 * Interval (the first, cut short, or the one to date) is hatched. Hovering, focusing or tapping a
 * bar shows its Interval and amount on a plate.
 */

export interface ChartSeries {
  id: string;
  name: string;
  color: string;
  intervals: readonly CategoryTotalInterval[];
}

interface CategoryIntervalChartProps {
  groupName: string;
  type: CategoryGroupType;
  series: readonly ChartSeries[];
  /** The Category in focus: its bars stand out and open its Transactions. */
  focusId?: string;
}

/** Fine `surface` stripes over a partial Interval's fill. */
const PARTIAL_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(135deg, var(--color-surface) 0 2px, transparent 2px 5px)',
};

export function CategoryIntervalChart({
  groupName,
  type,
  series,
  focusId,
}: CategoryIntervalChartProps) {
  const fmt = useFormatter();
  const money = (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY });
  const { zeroTop, bars } = stackedBars(type, series);
  const { active, chartProps, itemProps, linkClick } = useTapToShow();
  const colors = new Map(series.map((s) => [s.id, s.color]));
  const focus = series.find((s) => s.id === focusId);
  const intervals = series[0]?.intervals ?? [];

  return (
    <figure aria-label={`${groupName} by ${intervalNoun(intervals)}`} className="px-4 pt-2 pb-3">
      <div className="relative h-36 pt-10" {...chartProps}>
        <div className="relative flex h-full gap-1">
          <span
            aria-hidden
            className="absolute inset-x-0 border-t border-rule-strong"
            style={{ top: `${zeroTop}%` }}
          />
          {bars.map((bar, i) => {
            const shown = focus ? focus.intervals[i]!.valueMinor : bar.totalMinor;
            const label = `${intervalName(bar.interval)}: ${money(shown)}`;
            const marks = bar.segments.map((segment) => (
              <span
                key={segment.id}
                aria-hidden
                className="absolute inset-x-0 group-hover/bar:opacity-80"
                style={{
                  top: `${segment.top}%`,
                  height: `${segment.height}%`,
                  backgroundColor: colors.get(segment.id),
                  opacity: focus && focus.id !== segment.id ? 0.2 : 1,
                  ...(bar.interval.isPartial ? PARTIAL_STYLE : {}),
                }}
              />
            ));
            const className = 'group/bar relative h-full min-w-0 flex-1 rounded-sm';
            return focus ? (
              <Link
                key={bar.interval.key}
                href={categoryTransactionsHref(focus.id, bar.interval)}
                onClick={linkClick(i)}
                {...itemProps(i)}
                aria-label={label}
                className={className}
              >
                {marks}
              </Link>
            ) : (
              <span
                key={bar.interval.key}
                tabIndex={0}
                role="img"
                {...itemProps(i)}
                aria-label={label}
                className={className}
              >
                {marks}
              </span>
            );
          })}
        </div>
        {active !== null && bars[active] && (
          <IntervalPlate
            bar={bars[active]}
            amount={money(focus ? focus.intervals[active]!.valueMinor : bars[active].totalMinor)}
            index={active}
            count={bars.length}
          />
        )}
      </div>
      <div aria-hidden className="mt-2 flex gap-1 text-xs text-muted">
        {intervals.map((interval, i) => (
          <span
            key={interval.key}
            className={`min-w-0 flex-1 truncate text-center ${isIntervalLabelled(i, intervals.length) ? '' : 'invisible'}`}
          >
            {shortLabel(interval.label)}
          </span>
        ))}
      </div>
    </figure>
  );
}

interface IntervalPlateProps {
  bar: StackedBar;
  amount: string;
  index: number;
  count: number;
}

/** The picked Interval's name and amount, on the bars' `surface` plate. */
function IntervalPlate({ bar, amount, index, count }: IntervalPlateProps) {
  const left = ((index + 0.5) / count) * 100;
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(left)}`}
      style={{ left: `${left}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{intervalName(bar.interval)}</p>
      <p className="mt-0.5 text-ink tabular-nums">{amount}</p>
    </div>
  );
}
