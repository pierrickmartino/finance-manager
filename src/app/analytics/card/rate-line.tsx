'use client';

import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { EUR_FX_RATE_SUBTITLE, type EurFxRateCard } from '@/lib/analytics/cards';
import { formatSignedPercent } from '@/lib/format';
import { nearestSpot, rateLineSpots, type RateSpot } from '@/lib/analytics/rate-line';
import { alongPlot, steppedIndex } from '@/lib/reporting/plot-pointer';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from './chart-tooltip';
import { PlotControl } from './plot-control';
import type { PlotPointer } from './use-plot-pointer';

/**
 * The EUR FX rate Card's figures and line (GLOSSARY: EUR FX rate Card). Rates read with four
 * decimals in the user's number format; the line and the change in neutral marks (the ramp's
 * light step, `ink`), never income's or expense's colours, since a rising EUR is neither good nor
 * bad on its own. No figure links anywhere: no Transaction stands behind a rate.
 */

type Card = Pick<EurFxRateCard, 'from' | 'to' | 'start' | 'end' | 'change' | 'points'>;

/**
 * Its three figures: the start (its date under it when later than the Period's first day), the end
 * with its date under it, and the change.
 */
export function RateFigures({ card }: { card: Card }) {
  const fmt = useFormatter();
  const { start, end, change } = card;
  const figures = [
    {
      label: 'Start',
      value: start && fmt.rate(start.rate),
      // Late: no rate was in effect on the Period's first day, so it is the first in the Period.
      note: start && start.date > card.from ? `as of ${fmt.date(start.date)}` : null,
    },
    { label: 'End', value: end && fmt.rate(end.rate), note: end && `as of ${fmt.date(end.date)}` },
    {
      label: 'Change',
      value: change === null ? null : formatSignedPercent(change, fmt.percent),
      note: null,
    },
  ];
  return (
    <dl aria-label="EUR FX rate figures" className="grid grid-cols-3 gap-3">
      {figures.map((figure) => (
        <div key={figure.label} className="min-w-0">
          <dt className="text-xs text-muted">{figure.label}</dt>
          <dd className="text-lg text-ink tabular-nums">{figure.value ?? '—'}</dd>
          {figure.note && <dd className="text-xs text-muted tabular-nums">{figure.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/**
 * Which of the line's publication days is picked (ADR-0034): a mouse picks the one nearest it on
 * the date axis and drops it on leaving, a touch picks the one under the finger, and the arrow
 * keys (Home, End) step through them from the newest, which focus from the keyboard picks.
 * Nothing opens: no Transaction stands behind a rate.
 */
function useRatePointer(spots: readonly RateSpot[]): PlotPointer {
  const [active, setActive] = useState<number | null>(null);
  const count = spots.length;
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setActive(nearestSpot(spots, alongPlot(event.clientX - box.left, box.width) * 100));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = steppedIndex(event.key, active ?? count - 1, count);
    if (next === null) return;
    event.preventDefault();
    setActive(next);
  };
  return {
    active,
    isTappable: false,
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
    },
    controlProps: {
      onPointerDown: pick,
      onPointerMove: (event) => {
        if (event.pointerType === 'mouse') pick(event);
      },
      onPointerLeave: (event) => {
        if (event.pointerType === 'mouse') setActive(null);
      },
      onFocus: (event) => {
        if (event.currentTarget.matches(':focus-visible')) {
          setActive((current) => current ?? count - 1);
        }
      },
      onKeyDown,
    },
  };
}

/**
 * The picked point: a crosshair and a dot on the line, and its date and rate on a plate beside
 * them. Hidden from assistive technology, which hears the same from the plot's live region.
 */
function RateReadout({ spot }: { spot: RateSpot }) {
  const fmt = useFormatter();
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <span
        className="absolute top-0 bottom-0 w-px -translate-x-1/2 bg-rule-strong"
        style={{ left: `${spot.x}%` }}
      />
      <span
        className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ramp-1 bg-ramp-1 ring-2 ring-surface"
        style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
      />
      <div
        className={`${CHART_TOOLTIP_CLASS} ${tooltipSideClass(spot.x)}`}
        style={{ left: `${spot.x}%` }}
      >
        <p className="whitespace-nowrap text-muted tabular-nums">{fmt.date(spot.date)}</p>
        <p className="font-medium whitespace-nowrap text-ink tabular-nums">{fmt.rate(spot.rate)}</p>
      </div>
    </div>
  );
}

/**
 * Its line on a date axis from the Period's first day to today (`rateLineSpots`), one flat 2px
 * stroke in `ramp-1`, the axis' first and last days in `muted` under it. Its text equivalent says
 * what the line spans; the figures above it say its values. The plot is one focusable control
 * reading out a publication day's date and rate (`useRatePointer`); the line's lead spot, the
 * Period's first day at an earlier day's rate, is not one of them. It takes the height its Card is
 * given, as tall as Income vs. expense's beside it.
 */
export function RateLine({ card }: { card: Card }) {
  const fmt = useFormatter();
  const spots = rateLineSpots(card);
  const days = spots.slice(spots.length - card.points.length);
  const pointer = useRatePointer(days);
  const picked = pointer.active === null ? null : (days[pointer.active] ?? null);
  const path = spots.map((spot, i) => `${i === 0 ? 'M' : 'L'}${spot.x},${spot.y}`).join(' ');
  const { start, end } = card;
  // Its own high and low, so the line's height reads as what the rate moved, not as a scale.
  const high = spots.length > 0 ? spots.reduce((a, b) => (b.y < a.y ? b : a)) : null;
  const low = spots.length > 0 ? spots.reduce((a, b) => (b.y > a.y ? b : a)) : null;
  const marks = high && low && high.y !== low.y ? [high, low] : high ? [high] : [];
  const spoken =
    start && end
      ? `${EUR_FX_RATE_SUBTITLE} from ${fmt.date(card.from)} to ${fmt.date(card.to)}: ${fmt.rate(start.rate)} to ${fmt.rate(end.rate)}, over ${card.points.length} publication days`
      : `${EUR_FX_RATE_SUBTITLE} from ${fmt.date(card.from)} to ${fmt.date(card.to)}`;
  return (
    <figure className="flex flex-1 flex-col gap-2">
      <div
        className="relative ml-12 min-h-32 flex-1"
        data-testid="rate-line"
        onBlur={pointer.onBlur}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          role="img"
          aria-label={spoken}
        >
          <line
            x1={0}
            x2={100}
            y1={100}
            y2={100}
            className="stroke-rule"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          {spots.length > 1 && (
            <path
              d={path}
              fill="none"
              className="stroke-ramp-1"
              strokeWidth={2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {marks.map((mark) => (
            <span
              key={mark.y}
              className="absolute right-full mr-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted tabular-nums"
              style={{ top: `${mark.y}%` }}
            >
              {fmt.rate(mark.rate)}
            </span>
          ))}
        </div>
        {picked && <RateReadout spot={picked} />}
        {days.length > 0 && (
          <PlotControl
            pointer={pointer}
            label={`EUR FX rate line, ${days.length} publication days. Arrow keys pick a day and read its rate.`}
            announcement={
              picked && `${fmt.date(picked.date)}: ${fmt.rate(picked.rate)} ${EUR_FX_RATE_SUBTITLE}`
            }
          />
        )}
      </div>
      <figcaption
        className="ml-12 flex justify-between text-xs text-muted tabular-nums"
        aria-hidden
      >
        <span>{fmt.date(card.from)}</span>
        <span>{fmt.date(card.to)}</span>
      </figcaption>
    </figure>
  );
}
