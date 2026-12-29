'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactElement } from 'react';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from '@/app/analytics/card/chart-tooltip';
import { useTapToShow } from '@/app/analytics/card/use-plot-pointer';
import { useFormatter } from '@/components/formatter-provider';
import { ScaleLine, useRovingBars } from '@/components/interval-bars-parts';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import { isMonthLabelled, monthBars, type MonthBar } from '@/lib/financial-health/month-bars';
import type { MonthlyAmount, MonthMark } from '@/lib/financial-health/monthly';
import type { Formatter } from '@/lib/format';
import { axisLabels } from '@/lib/reporting/axis-labels';
import { intervalName } from '@/lib/reporting/interval-scale';

interface MonthlyChartProps {
  /** What it draws, as its heading: "Profit per month". */
  title: string;
  /** Every month of the Period, oldest first. */
  months: readonly MonthlyAmount[];
  /** What an amount above zero is called, and one below it: "Profit", "Loss". */
  words: { above: string; below: string };
}

/** The narrowest a month gets before the plot scrolls sideways in its own box. */
const MIN_MONTH_REM = 0.875;

/** The ramp's teal up, its clay down, as the Net worth bridge's; the side of zero says it too. */
const TONES = {
  above: { solid: 'bg-ramp-3', outline: 'border-ramp-3', color: 'var(--color-ramp-3)' },
  below: { solid: 'bg-ramp-below', outline: 'border-ramp-below', color: 'var(--color-ramp-below)' },
} as const;

type Side = keyof typeof TONES;

const sideOf = (amount: number): Side => (amount < 0 ? 'below' : 'above');

/** A partial month is hatched inside an outline, a complete one solid. */
function markOf(side: Side, isPartial: boolean) {
  const { solid, outline, color } = TONES[side];
  if (!isPartial) return { className: solid };
  return {
    className: `border ${outline}`,
    style: {
      backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 2px, transparent 2px 5px)`,
    },
  };
}

function BarMark({ month, bar }: { month: MonthlyAmount; bar: MonthBar }) {
  if (month.amount === 0) return null;
  const side = sideOf(month.amount);
  const { className, style } = markOf(side, month.isPartial);
  // Anchored to the zero line, so a tiny month's 2px never crosses it.
  const anchor =
    side === 'above' ? { bottom: `${100 - bar.top - bar.height}%` } : { top: `${bar.top}%` };
  return (
    <span
      className={`absolute inset-x-0 mx-auto max-w-16 group-hover/bar:opacity-80 ${className} ${
        side === 'above' ? 'rounded-t-sm' : 'rounded-b-sm'
      }`}
      style={{ ...style, ...anchor, height: `max(2px, ${bar.height}%)` }}
    />
  );
}

const MARK_WORDS: Record<MonthMark, string> = {
  lowest: 'Lowest complete month',
  highest: 'Highest complete month',
};

/** A month's mark: a triangle pointing down for the lowest, up for the highest. */
function MarkSign({ mark }: { mark: MonthMark }) {
  return (
    <svg aria-hidden viewBox="0 0 8 7" className="h-[7px] w-2 shrink-0 fill-ink">
      <path d={mark === 'lowest' ? 'M0 0h8L4 7z' : 'M0 7h8L4 0z'} />
    </svg>
  );
}

/** A month's marks, just above its bar, or above the zero line when it goes down. */
function BarMarks({ marks, bar }: { marks: readonly MonthMark[]; bar: MonthBar }) {
  return (
    <span
      className="absolute inset-x-0 mb-1.5 flex flex-col items-center gap-0.5"
      style={{ bottom: `${100 - bar.top}%` }}
    >
      {marks.map((mark) => (
        <MarkSign key={mark} mark={mark} />
      ))}
    </span>
  );
}

function LegendEntry({
  side,
  isPartial = false,
  label,
}: {
  side: Side;
  isPartial?: boolean;
  label: string;
}) {
  const { className, style } = markOf(side, isPartial);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={`size-2.5 rounded-sm ${className}`} style={style} />
      {label}
    </span>
  );
}

type ChartWords = MonthlyChartProps['words'];

const amountWords = ({ amount }: MonthlyAmount, words: ChartWords, fmt: Formatter): string => {
  const chf = fmt.amount(amount, { currency: BASE_CURRENCY });
  return amount === 0 ? chf : `${words[sideOf(amount)]} ${chf}`;
};

const marksWords = ({ marks = [] }: MonthlyAmount): string[] =>
  marks.map((mark) => MARK_WORDS[mark]);

/** The chart's heading and its key, naming only what it draws. */
function ChartCaption({ title, months, words }: MonthlyChartProps) {
  const markKinds = [...new Set(months.flatMap(({ marks = [] }) => marks))];
  return (
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <span className={GROUP_LABEL_CLASS}>{title}</span>
      <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <LegendEntry side="above" label={words.above} />
        {months.some(({ amount }) => amount < 0) && (
          <LegendEntry side="below" label={words.below} />
        )}
        {months.some(({ isPartial }) => isPartial) && (
          <LegendEntry side="above" isPartial label="Partial month" />
        )}
        {markKinds.map((mark) => (
          <span key={mark} className="inline-flex items-center gap-1.5">
            <MarkSign mark={mark} />
            {MARK_WORDS[mark]}
          </span>
        ))}
      </span>
      <span className="sr-only">Use the arrow keys to move between months.</span>
    </figcaption>
  );
}

/** What the pointed month says, over the bars at `left` percent. */
function MonthPlate({
  month,
  left,
  words,
}: {
  month: MonthlyAmount;
  left: number;
  words: ChartWords;
}) {
  const fmt = useFormatter();
  return (
    <div
      aria-hidden
      className={`pointer-events-none ${CHART_TOOLTIP_CLASS} ${tooltipSideClass(left)}`}
      style={{ left: `${left}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{intervalName(month)}</p>
      <p className="mt-0.5 whitespace-nowrap text-ink tabular-nums">
        {amountWords(month, words, fmt)}
      </p>
      {marksWords(month).map((mark) => (
        <p key={mark} className="whitespace-nowrap text-muted">
          {mark}
        </p>
      ))}
    </div>
  );
}

/** The months' bars over their zero line, each a link that says its month, and the plate. */
function MonthBars({ months, words }: Pick<MonthlyChartProps, 'months' | 'words'>) {
  const fmt = useFormatter();
  const { zeroTop, top, bars } = monthBars(months.map(({ amount }) => amount));
  const { active, chartProps, itemProps, linkClick } = useTapToShow();
  const { rowProps, barProps } = useRovingBars(months.length);
  const picked = active === null ? undefined : months[active];
  return (
    <div className="relative h-56 pt-10" {...chartProps}>
      <div className="relative flex h-full gap-0.5 sm:gap-1" {...rowProps}>
        {top > 0 && (
          <ScaleLine label={fmt.amount(top, { currency: BASE_CURRENCY, isWhole: true })} />
        )}
        <span
          aria-hidden
          className="absolute inset-x-0 border-t border-rule-strong"
          style={{ top: `${zeroTop}%` }}
        />
        {months.map((month, index) => (
          <Link
            key={month.key}
            href={month.href}
            onClick={linkClick(index)}
            {...itemProps(index)}
            {...barProps(index)}
            aria-label={[
              `${intervalName(month)}: ${amountWords(month, words, fmt)}`,
              ...marksWords(month),
            ].join(', ')}
            className="group/bar relative h-full min-w-0 flex-1 rounded-sm"
          >
            <BarMark month={month} bar={bars[index]!} />
            {month.marks && <BarMarks marks={month.marks} bar={bars[index]!} />}
          </Link>
        ))}
      </div>
      {picked && (
        <MonthPlate month={picked} left={((active! + 0.5) / months.length) * 100} words={words} />
      )}
    </div>
  );
}

/** The months' names under their bars, those there is room for. */
function MonthLabels({ months }: Pick<MonthlyChartProps, 'months'>) {
  const labels = axisLabels(months, isMonthLabelled);
  return (
    <div aria-hidden className="mt-2 flex h-4 gap-0.5 text-xs text-muted sm:gap-1">
      {months.map(({ key }, index) => (
        <span key={key} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
          {labels[index]}
        </span>
      ))}
    </div>
  );
}

/**
 * A figure of Financial health in each calendar month of the Period: a bar per month, up above
 * zero and down below it, a partial month hatched. Each bar is a link to its Transactions that
 * says its month, its side and its amount, which is the chart's text equivalent; hovering,
 * focusing or a first tap shows the same on a plate. A marked month (its lowest, its highest) has
 * a triangle over its bar, and says so in the same words. The bars take Tab once and the arrow keys
 * walk them (ADR-0034). A long Period scrolls in its own box, from its latest months.
 */
export function MonthlyChart(props: MonthlyChartProps): ReactElement {
  const { title, months, words } = props;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollLeft = box.scrollWidth;
  }, [months.length]);
  return (
    <figure aria-label={title} className="flex min-w-0 flex-col gap-2">
      <ChartCaption {...props} />
      <div ref={scroller} className="overflow-x-auto">
        <div className="px-3" style={{ minWidth: `${months.length * MIN_MONTH_REM}rem` }}>
          <MonthBars months={months} words={words} />
          <MonthLabels months={months} />
        </div>
      </div>
    </figure>
  );
}
