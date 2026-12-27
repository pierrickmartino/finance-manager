'use client';

import { useId } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { FIGURE_LABEL_CLASS, STATEMENT_HEADLINE_CLASS } from '@/components/surface';
import { formatBasisPoints } from '@/lib/mortgages/basis-points';
import {
  AFFORDABILITY_RATE,
  MAX_SIMULATED_RATE,
  MIN_SIMULATED_RATE,
  SIMULATED_RATE_STEP,
} from '@/lib/mortgages/rate-stress';

const MARKS = [0, 200, 400, AFFORDABILITY_RATE, 600] as const;
const BASIS_POINTS_PER_PERCENT = 100;

/** Where a rate stands on the track, whose ends the thumb's centre stops 8px short of. */
const markLeft = (rate: number): string => {
  const share = (rate - MIN_SIMULATED_RATE) / (MAX_SIMULATED_RATE - MIN_SIMULATED_RATE);
  return `calc(0.5rem + (100% - 1rem) * ${share})`;
};

interface RateSliderProps {
  /** Basis points. */
  rate: number;
  onChange: (rate: number) => void;
}

/** The Simulated rate, dragged or stepped with the arrow keys, 5% marked under it. */
export function RateSlider({ rate, onChange }: RateSliderProps) {
  const fmt = useFormatter();
  const id = useId();
  const text = formatBasisPoints(rate, fmt.settings.numberFormat);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className={FIGURE_LABEL_CLASS}>
          Simulated rate
        </label>
        <span aria-hidden className={STATEMENT_HEADLINE_CLASS}>
          {text}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={MIN_SIMULATED_RATE}
        max={MAX_SIMULATED_RATE}
        step={SIMULATED_RATE_STEP}
        value={rate}
        aria-valuetext={text}
        onChange={(event) => onChange(Number(event.target.value))}
        className="m-0 h-8 w-full cursor-pointer accent-accent pointer-coarse:h-11"
      />
      <div aria-hidden className="relative h-4 text-xs text-muted tabular-nums">
        {MARKS.map((mark) => (
          <span
            key={mark}
            className={`absolute -translate-x-1/2 ${mark === AFFORDABILITY_RATE ? 'font-medium text-ink' : ''}`}
            style={{ left: markLeft(mark) }}
          >
            {mark / BASIS_POINTS_PER_PERCENT}%
          </span>
        ))}
      </div>
      <p className="text-xs text-muted">
        Swiss banks commonly count 5% when they check that a Mortgage can be afforded.
      </p>
    </div>
  );
}
