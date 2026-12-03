'use client';

import Link from 'next/link';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from '@/app/analytics/card/chart-tooltip';
import { shortLabel } from '@/app/analytics/card/marks';
import { useTapToShow } from '@/app/analytics/card/use-plot-pointer';
import { useFormatter } from '@/components/formatter-provider';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { PayeeTotalMonth } from '@/server/services/payees';
import { payeeMonthBars, type PayeeMonthBar } from './month-bars';

/**
 * A Payee's net by month over its Payee total's window (docs/design-system.md, "Charts"): one
 * bar per month in neutral ink over a `rule-strong` zero line, money out up and a month with a
 * positive net below; a partial month (the first, cut short, or the running one "to date") is
 * hatched, as a partial Interval on an Analytics Card. Hovering, focusing or tapping a bar shows
 * its month and amount on a plate; each bar opens the month's Transactions of the Payee (on a
 * touch screen, the first tap shows the plate and the second opens it).
 */

interface PayeeMonthChartProps {
  payeeId: string;
  payeeName: string;
  months: PayeeTotalMonth[];
}

/** How many month labels fit under the plot: every other one of a 13-month window. */
const LABEL_STEP = 2;

/** An amount in the Base currency, as every Payee total. */
function useMoney(): (minor: number) => string {
  const fmt = useFormatter();
  return (minor) => fmt.amount(minor, { currency: BASE_CURRENCY });
}

export function PayeeMonthChart({ payeeId, payeeName, months }: PayeeMonthChartProps) {
  const money = useMoney();
  const { zeroTop, bars } = payeeMonthBars(payeeId, months);
  const { active, chartProps, itemProps, linkClick } = useTapToShow();

  return (
    <figure aria-label={`${payeeName} by month`} className="px-4 pt-2 pb-3">
      <div className="relative h-32 pt-10" {...chartProps}>
        <div className="relative flex h-full gap-1">
          <span
            aria-hidden
            className="absolute inset-x-0 border-t border-rule-strong"
            style={{ top: `${zeroTop}%` }}
          />
          {bars.map((bar, i) => (
            <Link
              key={bar.key}
              href={bar.href}
              onClick={linkClick(i)}
              {...itemProps(i)}
              aria-label={`${bar.name}: ${money(bar.valueMinor)}`}
              className="group/bar relative h-full min-w-0 flex-1 rounded-sm"
            >
              <BarMark bar={bar} />
            </Link>
          ))}
        </div>
        {active !== null && bars[active] && (
          <MonthPlate bar={bars[active]} index={active} count={bars.length} />
        )}
      </div>
      <MonthLabels months={months} />
    </figure>
  );
}

interface MonthPlateProps {
  bar: PayeeMonthBar;
  /** Where the bar sits among `count`, to hang the plate over it. */
  index: number;
  count: number;
}

/** The picked month's name and amount, on the bars' `surface` plate. */
function MonthPlate({ bar, index, count }: MonthPlateProps) {
  const money = useMoney();
  const left = ((index + 0.5) / count) * 100;
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(left)}`}
      style={{ left: `${left}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{bar.name}</p>
      <p className="mt-0.5 text-ink tabular-nums">{money(bar.valueMinor)}</p>
    </div>
  );
}

/** The month labels under the plot, every other one, counting back from the latest. */
function MonthLabels({ months }: { months: readonly PayeeTotalMonth[] }) {
  // The latest month is drawn last: its labels always show, counting back from it.
  const isLabelled = (i: number) => (months.length - 1 - i) % LABEL_STEP === 0;
  return (
    <div aria-hidden className="mt-2 flex gap-1 text-xs text-muted">
      {months.map((month, i) => (
        <span
          key={month.key}
          className={`min-w-0 flex-1 truncate text-center ${isLabelled(i) ? '' : 'invisible'}`}
        >
          {shortLabel(month.label)}
        </span>
      ))}
    </div>
  );
}

/**
 * A partial month's fill: the same neutral ink, hatched, inside an outline of it (the ramp's
 * `bg-hatch` is Analytics' own, and the Payees page stays out of the ramp).
 */
const PARTIAL_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(135deg, var(--color-ink-soft) 0 3px, transparent 3px 6px)',
};

/**
 * A month's bar: from the zero line up (money out) or down (a positive net), anchored to the
 * zero line so a tiny month's 2px stub never crosses it; hatched if partial.
 */
function BarMark({ bar }: { bar: PayeeMonthBar }) {
  if (bar.height === 0) return null;
  const anchor = bar.isAboveZero
    ? { bottom: `${100 - bar.top - bar.height}%` }
    : { top: `${bar.top}%` };
  return (
    <span
      data-partial={bar.isPartial || undefined}
      className={`absolute inset-x-0 group-hover/bar:opacity-80 ${
        bar.isPartial ? 'border border-ink-soft' : 'bg-ink-soft'
      } ${bar.isAboveZero ? 'rounded-t-sm' : 'rounded-b-sm'}`}
      style={{
        ...anchor,
        height: `max(2px, ${bar.height}%)`,
        ...(bar.isPartial ? PARTIAL_STYLE : {}),
      }}
    />
  );
}
