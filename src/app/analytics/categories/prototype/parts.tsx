'use client';

import { motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useId, type ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { TreeHeatmap } from '@/lib/reporting/heatmap';
import type { TypeGroups } from './model';

/** PROTOTYPE, throwaway: the few pieces the variants share. */

export interface VariantProps {
  map: TreeHeatmap;
  /** The Interval toggle, when the Period offers a choice. */
  controls?: ReactNode;
}

const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
const STILL = { duration: 0 } as const;

/** One transition for every movement, none under reduced motion (ADR-0050). */
export function Moving({ children }: { children: ReactNode }) {
  const isReduced = useReducedMotion();
  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      {children}
    </MotionConfig>
  );
}

export function useMoney() {
  const fmt = useFormatter();
  return {
    whole: (value: number) => fmt.amount(value, { isWhole: true }),
    chf: (value: number) => fmt.amount(value, { currency: BASE_CURRENCY, isWhole: true }),
    full: (value: number) => fmt.amount(value, { currency: BASE_CURRENCY }),
  };
}

interface TypeToggleProps {
  types: readonly TypeGroups[];
  value: string;
  onChange: (label: string) => void;
}

/** Income, Expense, …: the chosen segment's fill slides to the next one picked. */
export function TypeToggle({ types, value, onChange }: TypeToggleProps) {
  const id = useId();
  return (
    <div role="group" aria-label="Category type" className={`${SEGMENTED_CONTROL_CLASS} w-fit`}>
      {types.map(({ label }) => (
        <button
          key={label}
          type="button"
          aria-pressed={label === value}
          onClick={() => onChange(label)}
          className={`touch-target relative rounded-md px-2.5 py-1 text-xs font-medium ${
            label === value ? 'text-on-ink' : 'text-ink-soft hover:text-ink'
          }`}
        >
          {label === value && (
            <motion.span layoutId={id} className="absolute inset-0 rounded-md bg-ink" />
          )}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  );
}
