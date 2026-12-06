'use client';

import { BASE_CURRENCY } from '@/server/services/fx/constants';
import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { cssGradient, RAMP_FILLS } from '@/lib/color/ramp-fills';
import type { PeriodValue, TrendBarPeriod } from '@/lib/reporting/period-values';
import { intervalLabel } from '@/lib/reporting/interval-label';
import { trendBarPlate } from '@/lib/reporting/trend-bar-plate';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from './chart-tooltip';
import { useTapToShow } from './use-plot-pointer';

/**
 * The marks Analytics' Cards draw (docs/design-system.md, "Charts"): in the ramp,
 * with the latest full period hatched. Amounts in minor units, shown in CHF.
 */

/** Amounts in minor units, shown as whole CHF. */
export function useMoney(): (minor: number) => string {
  const fmt = useFormatter();
  return (minor) => fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });
}

/** "Oct 2026" → "Oct", "Q1 2025" → "Q1": axis labels keep only their first word. */
export const shortLabel = (label: string): string => label.split(' ')[0] ?? label;

/** How many periods the bars show: the latest half year reads at a glance. */
const BAR_PERIODS = 6;

/**
 * A bar's look: the marked one hatched, one below zero translucent `negative`, the rest the
 * ramp's gradient (atmosphere only: the hatching alone says which period is pointed out).
 */
function barTone(period: PeriodValue, isMarked: boolean): { className: string; image?: string } {
  if (isMarked) return { className: 'bg-hatch' };
  if (period.value < 0) return { className: 'bg-negative/50' };
  return { className: '', image: cssGradient(RAMP_FILLS.trendBar) };
}

interface TrendBarTooltipProps {
  period: TrendBarPeriod;
  /** The picked bar's place among the `count` bars shown. */
  index: number;
  count: number;
  money: (minor: number) => string;
}

/** The picked bar's plate: its Interval in full and its signed value, kept inside the plot. */
function TrendBarTooltip({ period, index, count, money }: TrendBarTooltipProps) {
  const center = ((index + 0.5) / count) * 100;
  const plate = trendBarPlate(period, money);
  return (
    <div
      aria-hidden
      data-testid="trend-bar-plate"
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(center)}`}
      style={{ left: `${center}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{plate.heading}</p>
      <p className="mt-0.5 text-ink tabular-nums">{plate.value}</p>
    </div>
  );
}

/**
 * The latest periods as rounded bars, the latest one hatched and labelled: the latest full one,
 * or the running one when the range reaches today. Hovering with a mouse, focusing from the
 * keyboard or tapping a bar shows its plate, and the latest bar's label hides meanwhile; each
 * bar opens its Drill-down (on a touch screen, the first tap shows the plate and the second
 * opens it: the mouse and focus events a tap also fires pick nothing).
 */
export function MonthBars({ periods }: { periods: TrendBarPeriod[] }) {
  const money = useMoney();
  const shown = periods.slice(-BAR_PERIODS);
  const marked = shown.length - 1;
  const max = Math.max(1, ...shown.map((period) => Math.abs(period.value)));
  const { active, chartProps, itemProps, linkClick } = useTapToShow();

  return (
    <figure className="relative flex h-52 items-end gap-1.5 pt-8 @xs:gap-3" {...chartProps}>
      {shown.map((period, i) => {
        const tone = barTone(period, i === marked);
        return (
          <Link
            key={period.key ?? period.label}
            href={period.href}
            onClick={linkClick(i)}
            {...itemProps(i)}
            aria-label={`${intervalLabel(period)}: ${money(period.value)}`}
            className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
          >
            <span className="relative flex w-full flex-1 items-end">
              {/* The latest bar's label, at rest only: a picked bar's plate takes its place. */}
              {i === marked && active === null && (
                <span className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2 py-1 text-xs whitespace-nowrap text-paper">
                  {money(period.value)}
                </span>
              )}
              <span
                className={`w-full rounded-sm group-hover:opacity-80 ${tone.className}`}
                style={{
                  height: `${Math.max(4, (Math.abs(period.value) / max) * 100)}%`,
                  backgroundImage: tone.image,
                }}
              />
            </span>
            <span className="text-xs text-muted">{shortLabel(period.label)}</span>
          </Link>
        );
      })}
      {active !== null && shown[active] && (
        <TrendBarTooltip period={shown[active]} index={active} count={shown.length} money={money} />
      )}
    </figure>
  );
}
