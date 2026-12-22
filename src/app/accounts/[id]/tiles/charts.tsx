'use client';

import { motion, useReducedMotion } from 'motion/react';
import { LINE_HEIGHT, LINE_WIDTH, type BalanceLine } from './balance-line';

/** `--motion-ease-nav`, for the motion library. */
const EASE = [0.16, 1, 0.3, 1] as const;

/** How a chart of one Period turns into another's: at once under reduced motion. */
function useChange() {
  return useReducedMotion() ? { duration: 0 } : { duration: 0.6, ease: EASE };
}

/** The balance day by day down to zero. Decorative: its figures stand beside it as text. */
export function BalanceChart({ line, area, className }: BalanceLine & { className: string }) {
  const change = useChange();
  return (
    <svg
      viewBox={`0 0 ${LINE_WIDTH} ${LINE_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
      className={className}
    >
      <motion.path
        initial={false}
        animate={{ d: area }}
        transition={change}
        className="fill-ramp-5/30"
      />
      <motion.path
        initial={false}
        animate={{ d: line }}
        transition={change}
        fill="none"
        strokeWidth={1.75}
        vectorEffect="non-scaling-stroke"
        className="stroke-ramp-1"
      />
    </svg>
  );
}

/** A month's money in and out, both as sizes above zero. */
export interface MoneyMonth {
  key: string;
  label: string;
  moneyIn: number;
  moneyOut: number;
}

/** Each month's money in above the line and money out below it, on one scale. Decorative. */
export function MoneyChart({
  months,
  className,
}: {
  months: readonly MoneyMonth[];
  className: string;
}) {
  const change = useChange();
  const most = Math.max(1, ...months.flatMap(({ moneyIn, moneyOut }) => [moneyIn, moneyOut]));
  return (
    <div aria-hidden className={`flex gap-1.5 ${className}`}>
      {months.map(({ key, label, moneyIn, moneyOut }) => (
        <div
          key={key}
          title={label}
          className="flex max-w-16 min-w-0 flex-1 flex-col divide-y divide-rule-strong"
        >
          <div className="flex-1">
            <motion.div
              initial={false}
              animate={{ scaleY: moneyIn / most }}
              transition={change}
              className="h-full origin-bottom bg-positive/80"
            />
          </div>
          <div className="flex-1">
            <motion.div
              initial={false}
              animate={{ scaleY: moneyOut / most }}
              transition={change}
              className="h-full origin-top bg-ramp-4"
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A share of the largest, as a thin bar: `accent` for the chosen one. */
export function ShareBar({ share, isChosen = false }: { share: number; isChosen?: boolean }) {
  const change = useChange();
  return (
    <span aria-hidden className="mt-1 block h-1 bg-sunken">
      <motion.span
        initial={false}
        animate={{ scaleX: Math.max(0, share) }}
        transition={change}
        className={`block h-full origin-left ${isChosen ? 'bg-accent' : 'bg-ramp-3'}`}
      />
    </span>
  );
}
