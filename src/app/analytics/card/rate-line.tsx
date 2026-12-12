'use client';

import { useFormatter } from '@/components/formatter-provider';
import type { EurFxRateCard } from '@/lib/analytics/cards';
import { rateLineSpots } from '@/lib/analytics/rate-line';

/**
 * The EUR FX rate Card's figures and line (GLOSSARY: EUR FX rate Card). Rates read with four
 * decimals in the user's number format; the line and the change in neutral marks (the ramp's
 * light step, `ink`), never income's or expense's colours, since a rising EUR is neither good nor
 * bad on its own. No figure links anywhere: no Transaction stands behind a rate.
 */

type Card = Pick<EurFxRateCard, 'from' | 'to' | 'start' | 'end' | 'change' | 'points'>;

/** The change, signed: "+1.2%", "-1.0%", "0.0%". */
function signedPercent(change: number, percent: (share: number) => string): string {
  const sign = change > 0 ? '+' : change < 0 ? '-' : '';
  return `${sign}${percent(Math.abs(change))}`;
}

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
      value: change === null ? null : signedPercent(change, fmt.percent),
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
 * Its line on a date axis from the Period's first day to today (`rateLineSpots`), one flat 2px
 * stroke in `ramp-1`, the axis' first and last days in `muted` under it. Its text equivalent says
 * what the line spans; the figures above it say its values.
 */
export function RateLine({ card }: { card: Card }) {
  const fmt = useFormatter();
  const spots = rateLineSpots(card);
  const path = spots.map((spot, i) => `${i === 0 ? 'M' : 'L'}${spot.x},${spot.y}`).join(' ');
  const { start, end } = card;
  const spoken =
    start && end
      ? `CHF per 1 EUR from ${fmt.date(card.from)} to ${fmt.date(card.to)}: ${fmt.rate(start.rate)} to ${fmt.rate(end.rate)}, over ${card.points.length} publication days`
      : `CHF per 1 EUR from ${fmt.date(card.from)} to ${fmt.date(card.to)}`;
  return (
    <figure className="flex flex-col gap-1.5">
      <div className="relative h-32" data-testid="rate-line">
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
      </div>
      <figcaption className="flex justify-between text-xs text-muted tabular-nums" aria-hidden>
        <span>{fmt.date(card.from)}</span>
        <span>{fmt.date(card.to)}</span>
      </figcaption>
    </figure>
  );
}
