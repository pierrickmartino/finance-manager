'use client';

import { motion } from 'motion/react';
import type { KeyboardEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';

const YEAR_OF_DATES = 12;

/** How many dates each key moves by. */
const KEY_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -YEAR_OF_DATES,
  PageUp: YEAR_OF_DATES,
  Home: -Infinity,
  End: Infinity,
};

/** Past this share of the plot, a label hangs on the handle's left, so it stays inside. */
const LATE = 80;

interface PlayheadProps {
  label: string;
  dates: readonly string[];
  index: number;
  /** Its place and its dot's, in % of the plot. */
  left: number;
  top: number;
  /** The date shown, in the accent; else the one it is compared with. */
  isMain?: boolean;
  onMove: (index: number) => void;
}

/** A handle on the timeline, a slider over its dates: the chart drags it, the keys step it. */
export function Playhead({ label, dates, index, left, top, isMain, onMove }: PlayheadProps) {
  const fmt = useFormatter();
  const text = fmt.date(dates[index]!);
  const last = dates.length - 1;
  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (step === undefined || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    onMove(Math.min(last, Math.max(0, index + step)));
  };
  const look = isMain
    ? { line: 'border-accent', dot: 'bg-accent', plate: 'top-1.5 bg-accent-tint text-accent-ink' }
    : {
        line: 'border-dashed border-ink-soft',
        dot: 'bg-ink-soft',
        plate: 'top-8 bg-sunken text-ink-soft',
      };
  return (
    <motion.div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={index}
      aria-valuetext={text}
      onKeyDown={onKeyDown}
      initial={false}
      animate={{ left: `${left}%` }}
      className="absolute inset-y-0 -ml-3 w-6"
    >
      <span className={`absolute inset-y-0 left-1/2 border-l ${look.line}`} />
      <motion.span
        initial={false}
        animate={{ top: `${top}%` }}
        className={`absolute left-1/2 -mt-1.5 -ml-1.5 size-3 rounded-full ring-2 ring-paper ${look.dot}`}
      />
      <span
        aria-hidden
        className={`absolute rounded-md px-1.5 py-0.5 text-xs whitespace-nowrap tabular-nums ${left > LATE ? 'right-4' : 'left-4'} ${look.plate}`}
      >
        {text}
      </span>
    </motion.div>
  );
}
