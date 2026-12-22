'use client';

import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import {
  BADGE_CLASS,
  CARD_CLASS,
  SEGMENTED_CONTROL_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import { SPRING, type ProtoPayment, type VariantProps } from './model';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function RollingDigit({ digit }: { digit: number }) {
  const isReduced = useReducedMotion();
  return (
    <span className="relative inline-block h-[1.15em] overflow-hidden align-bottom leading-[1.15]">
      <span className="invisible">0</span>
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col"
        initial={false}
        animate={{ y: `${-digit * 10}%` }}
        transition={isReduced ? { duration: 0 } : { ...SPRING, damping: 34 }}
      >
        {DIGITS.map((value) => (
          <span key={value}>{value}</span>
        ))}
      </motion.span>
    </span>
  );
}

/** A CHF amount in whole francs whose digits roll to their new value; read out as plain text. */
export function RollingAmount({ minor, className = '' }: { minor: number; className?: string }) {
  const fmt = useFormatter();
  const text = fmt.amount(Math.round(minor), { currency: 'CHF', isWhole: true });
  const chars = [...text];
  return (
    <span className={`inline-block whitespace-pre tabular-nums ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {chars.map((char, index) => {
          // Keyed from the right, so the units digit stays the units digit as the length changes.
          const place = chars.length - index;
          return /\d/.test(char) ? (
            <RollingDigit key={`d${place}`} digit={Number(char)} />
          ) : (
            <span key={`c${place}`} className="inline-block align-bottom leading-[1.15]">
              {char}
            </span>
          );
        })}
      </span>
    </span>
  );
}

interface SegmentsProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** The segmented control with its `ink` segment sliding to the choice. */
export function Segments<T extends string>({ label, options, value, onChange }: SegmentsProps<T>) {
  return (
    <div role="group" aria-label={label} className={`${SEGMENTED_CONTROL_CLASS} w-fit`}>
      {options.map((option) => {
        const isOn = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(option.value)}
            className={`touch-target relative rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${isOn ? 'text-on-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {isOn && (
              <motion.span
                layoutId={`segment-${label}`}
                transition={SPRING}
                className="absolute inset-0 rounded-md bg-ink"
              />
            )}
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Badges({ payment }: { payment: ProtoPayment }) {
  return payment.badges.map((badge) => (
    <span key={badge.label} className={`${BADGE_CLASS[badge.tone]} whitespace-nowrap`}>
      {badge.label}
    </span>
  ));
}

/** The Ended and dismissed series, folded at the foot of every variant. */
export function Tray({
  ended,
  dismissed,
  onRestore,
}: Pick<VariantProps, 'ended' | 'dismissed' | 'onRestore'>) {
  const groups = [
    { title: 'Ended', payments: ended, canRestore: false },
    { title: 'Dismissed', payments: dismissed, canRestore: true },
  ].filter((group) => group.payments.length > 0);
  return groups.map(({ title, payments, canRestore }) => (
    <details key={title} className={`${CARD_CLASS} text-sm`}>
      <summary className="cursor-pointer px-4 py-3 text-muted">
        {title} ({payments.length})
      </summary>
      <ul className="divide-y divide-rule border-t border-rule">
        {payments.map((payment) => (
          <li key={payment.key} className="flex items-center gap-3 px-4 py-2">
            <Link href={payment.href} className="min-w-0 truncate font-medium hover:underline">
              {payment.name}
            </Link>
            <span className="ml-auto text-right text-muted">{payment.whenText}</span>
            {canRestore && (
              <button
                type="button"
                className={SMALL_BUTTON_CLASS}
                onClick={() => onRestore(payment.key)}
              >
                Restore
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  ));
}
