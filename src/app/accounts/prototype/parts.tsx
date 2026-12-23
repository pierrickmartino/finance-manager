'use client';
/** PROTOTYPE: throwaway, see README.md. The few marks the variants share. */

import { motion } from 'motion/react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';

/** Quick enough to follow a drag, settling without a bounce. */
export const SPRING = { type: 'spring', stiffness: 300, damping: 34 } as const;
export const STILL = { duration: 0 } as const;

const W = 100;
const H = 100;
const PAD = 6;

/** A line's history, in its own scale: a shape to compare, never the only way to read a value. */
export function Spark({
  values,
  className,
  isFilled = false,
}: {
  values: readonly (number | null)[];
  className: string;
  isFilled?: boolean;
}) {
  const known = values.filter((value) => value !== null);
  const low = Math.min(...known);
  const span = Math.max(...known) - low;
  const spots = values.flatMap((value, i) =>
    value === null
      ? []
      : [
          [
            (i / (values.length - 1)) * W,
            span === 0 ? H / 2 : H - PAD - ((value - low) / span) * (H - 2 * PAD),
          ] as const,
        ],
  );
  if (spots.length < 2) return <span className={className} />;
  const line = `M${spots.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L')}`;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={`block overflow-visible ${className}`}
    >
      {isFilled && (
        <path d={`${line}L${W},${H}L${spots[0]![0]},${H}Z`} className="fill-current opacity-10" />
      )}
      <path
        d={line}
        fill="none"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        className="stroke-current stroke-[1.5]"
      />
    </svg>
  );
}

/** "CHF +250.00", coloured by its direction. Its digits roll where what it compares can change. */
export function Change({
  minor,
  currency,
  className = '',
  isRolling = false,
}: {
  minor: number | null;
  currency?: string;
  className?: string;
  isRolling?: boolean;
}) {
  const fmt = useFormatter();
  if (minor === null) return <span className={`text-muted ${className}`}>—</span>;
  const tone = minor > 0 ? 'text-positive' : minor < 0 ? 'text-negative' : 'text-muted';
  const text = `${currency ? `${currency} ` : ''}${minor > 0 ? '+' : ''}${fmt.amount(minor)}`;
  return (
    <span className={`tabular-nums transition-colors ${tone} ${className}`}>
      {isRolling ? <RollingAmount text={text} /> : text}
    </span>
  );
}

/** A segmented control whose chosen segment slides to the next one picked. */
export function SlidingSegments<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-md border border-rule p-0.5 text-sm"
    >
      {options.map((option) => {
        const isOn = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(option.value)}
            className={`touch-target relative rounded-sm px-2.5 py-1 ${isOn ? 'text-on-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {isOn && (
              <motion.span
                layoutId={`segment-${label}`}
                className="absolute inset-0 bg-ink"
                style={{ borderRadius: 4 }}
              />
            )}
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
