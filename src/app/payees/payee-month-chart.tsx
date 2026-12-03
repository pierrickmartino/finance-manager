'use client';

import Link from 'next/link';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from '@/app/analytics/card/chart-tooltip';
import { shortLabel } from '@/app/analytics/card/marks';
import { useTapToShow } from '@/app/analytics/card/use-plot-pointer';
import { useFormatter } from '@/components/formatter-provider';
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

export function PayeeMonthChart({ payeeId, payeeName, months }: PayeeMonthChartProps) {
  const fmt = useFormatter();
  const money = (minor: number) => fmt.amount(minor, { currency: 'CHF' });
  const { zeroTop, bars } = payeeMonthBars(payeeId, months);
  const { active, chartProps, itemProps, linkClick } = useTapToShow();
  const picked = active === null ? undefined : bars[active];
  // The latest month is drawn last: its labels always show, counting back from it.
  const isLabelled = (i: number) => (bars.length - 1 - i) % LABEL_STEP === 0;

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
        {picked && active !== null && (
          <div
            aria-hidden
            className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(((active + 0.5) / bars.length) * 100)}`}
            style={{ left: `${((active + 0.5) / bars.length) * 100}%` }}
          >
            <p className="font-medium whitespace-nowrap text-ink">{picked.name}</p>
            <p className="mt-0.5 text-ink tabular-nums">{money(picked.valueMinor)}</p>
          </div>
        )}
      </div>
      <div aria-hidden className="mt-2 flex gap-1 text-xs text-muted">
        {bars.map((bar, i) => (
          <span
            key={bar.key}
            className={`min-w-0 flex-1 truncate text-center ${isLabelled(i) ? '' : 'invisible'}`}
          >
            {shortLabel(months[i]!.label)}
          </span>
        ))}
      </div>
    </figure>
  );
}

/**
 * A partial month's fill: the same neutral ink, hatched, inside an outline of it (the ramp's
 * `bg-hatch` is Analytics' own, and the Payees page stays out of the ramp).
 */
const SET_APART_STYLE = {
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
      data-partial={bar.isSetApart || undefined}
      className={`absolute inset-x-0 group-hover/bar:opacity-80 ${
        bar.isSetApart ? 'border border-ink-soft' : 'bg-ink-soft'
      } ${bar.isAboveZero ? 'rounded-t-sm' : 'rounded-b-sm'}`}
      style={{
        ...anchor,
        height: `max(2px, ${bar.height}%)`,
        ...(bar.isSetApart ? SET_APART_STYLE : {}),
      }}
    />
  );
}
