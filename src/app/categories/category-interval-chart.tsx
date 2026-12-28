'use client';

import Link from 'next/link';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from '@/app/analytics/card/chart-tooltip';
import { useTapToShow } from '@/app/analytics/card/use-plot-pointer';
import { useFormatter } from '@/components/formatter-provider';
import { BASE_CURRENCY } from '@/lib/currency';
import type { CategoryGroupType, CategoryTotalInterval } from '@/server/services/categories';
import { categoryTransactionsHref, groupTransactionsHref } from './category-links';
import { isIntervalLabelled } from '@/lib/reporting/interval-bars';
import { intervalName, intervalNoun } from '@/lib/reporting/interval-scale';
import { axisLabels } from '@/lib/reporting/axis-labels';
import { ROVING_BARS_HINT, ScaleLine, useRovingBars } from '@/components/interval-bars-parts';
import { stackedBars, type StackedBar } from '@/lib/reporting/stacked-bars';

/**
 * A Category group's net by Interval over the Categories page's Period (docs/design-system/charts.md,
 * "Charts"): one bar per Interval, stacked by the group's Categories in their series colours
 * over a `rule-strong` zero line, in the group's direction (`stackedBars`), under a dashed line
 * naming the tallest stack. Each bar opens the group's Transactions in its Interval; with one
 * Category in focus, the others fade and each bar opens that Category's. A partial Interval (the
 * first, cut short, or the one to date) is hatched. Hovering, focusing or tapping a bar shows its
 * Interval, its amount and each Category's part on a plate. The bars take Tab once and the arrow
 * keys walk them (ADR-0034).
 */

export interface ChartSeries {
  id: string;
  name: string;
  color: string;
  intervals: readonly CategoryTotalInterval[];
}

interface CategoryIntervalChartProps {
  groupId: string;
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
  groupId,
  groupName,
  type,
  series,
  focusId,
}: CategoryIntervalChartProps) {
  const fmt = useFormatter();
  // Its accessible names keep the cents; what is drawn is a total, in whole francs.
  const money = (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY });
  const whole = (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });
  const { zeroTop, topMinor, bars } = stackedBars(type, series);
  const { active, chartProps, itemProps, linkClick } = useTapToShow();
  const { rowProps, barProps } = useRovingBars(bars.length);
  const focus = series.find((s) => s.id === focusId);
  const intervals = series[0]?.intervals ?? [];
  const labels = axisLabels(intervals, isIntervalLabelled);
  const name = focus ? focus.name : groupName;

  return (
    <figure aria-label={`${name} by ${intervalNoun(intervals)}`} className="px-4 pt-2 pb-3">
      <figcaption className="sr-only">{ROVING_BARS_HINT}</figcaption>
      <div className="relative h-72 pt-10" {...chartProps}>
        <div className="relative flex h-full gap-1" {...rowProps}>
          {topMinor > 0 && <ScaleLine label={whole(topMinor)} />}
          <span
            aria-hidden
            className="absolute inset-x-0 border-t border-rule-strong"
            style={{ top: `${zeroTop}%` }}
          />
          {bars.map((bar, i) => {
            const shown = focus ? focus.intervals[i]!.valueMinor : bar.totalMinor;
            const href = focus
              ? categoryTransactionsHref(focus.id, bar.interval)
              : groupTransactionsHref(groupId, bar.interval);
            return (
              <Link
                key={bar.interval.key}
                href={href}
                onClick={linkClick(i)}
                {...itemProps(i)}
                {...barProps(i)}
                aria-label={`${intervalName(bar.interval)}: ${money(shown)}`}
                className="group/bar relative h-full min-w-0 flex-1 rounded-sm"
              >
                {bar.segments.map((segment) => (
                  <span
                    key={segment.id}
                    aria-hidden
                    className="absolute inset-x-0 group-hover/bar:opacity-80"
                    style={{
                      top: `${segment.top}%`,
                      height: `${segment.height}%`,
                      backgroundColor: series.find((s) => s.id === segment.id)?.color,
                      opacity: focus && focus.id !== segment.id ? 0.2 : 1,
                      ...(bar.interval.isPartial ? PARTIAL_STYLE : {}),
                    }}
                  />
                ))}
              </Link>
            );
          })}
        </div>
        {active !== null && bars[active] && (
          <IntervalPlate
            bar={bars[active]}
            series={series}
            focusId={focus?.id}
            whole={whole}
            index={active}
            count={bars.length}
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
  bar: StackedBar<CategoryTotalInterval>;
  series: readonly ChartSeries[];
  /** The Category in focus: the plate names it alone. */
  focusId: string | undefined;
  whole: (minor: number) => string;
  index: number;
  count: number;
}

/** The picked Interval's name, its amount and each Category's part, on the bars' plate. */
function IntervalPlate({ bar, series, focusId, whole, index, count }: IntervalPlateProps) {
  const left = ((index + 0.5) / count) * 100;
  const parts = series.flatMap((s) => {
    const segment = bar.segments.find((candidate) => candidate.id === s.id);
    return segment && (!focusId || focusId === s.id)
      ? [{ ...s, valueMinor: segment.valueMinor }]
      : [];
  });
  const amount = focusId ? (parts[0]?.valueMinor ?? 0) : bar.totalMinor;
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(left)}`}
      style={{ left: `${left}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{intervalName(bar.interval)}</p>
      <p className="mt-0.5 text-ink tabular-nums">{whole(amount)}</p>
      {!focusId && parts.length > 1 && (
        <ul className="mt-1.5 flex flex-col gap-0.5 border-t border-rule pt-1.5">
          {parts.map((part) => (
            <li key={part.id} className="flex items-center gap-2 whitespace-nowrap">
              <span
                className="size-2 shrink-0 rounded-sm"
                style={{ backgroundColor: part.color }}
              />
              <span className="flex-1 text-muted">{part.name}</span>
              <span className="text-ink tabular-nums">{whole(part.valueMinor)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
