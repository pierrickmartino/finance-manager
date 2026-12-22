'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useOptimistic, useTransition, type ReactNode } from 'react';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { useFormatter } from '@/components/formatter-provider';
import { BASE_CURRENCY } from '@/lib/currency';
import type { ProtoData } from './data';

/** PROTOTYPE, throwaway. The few small pieces the variants share; each keeps its own layout. */

/** Settles without a bounce: an instrument's needle. */
export const SPRING = { type: 'spring', stiffness: 260, damping: 32, mass: 0.8 } as const;
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

function RollingDigit({ digit }: { digit: number }) {
  return (
    <span className="relative inline-block h-[1.2em] overflow-hidden">
      <motion.span
        className="block"
        initial={false}
        animate={{ y: `${digit * -10}%` }}
        transition={SPRING}
      >
        {DIGITS.map((text) => (
          <span key={text} className="block h-[1.2em] leading-[1.2em]">
            {text}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

/**
 * An amount whose digits roll to their new value, each in its own place (keyed from the right, so
 * the units stay the units). Read out as plain text.
 */
export function Rolling({ text, className = '' }: { text: string; className?: string }) {
  const characters = [...text];
  return (
    <span className={`inline-flex whitespace-pre tabular-nums ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {characters.map((character, i) => {
          const place = characters.length - i;
          return /\d/.test(character) ? (
            <RollingDigit key={`d${place}`} digit={Number(character)} />
          ) : (
            <span key={`c${place}${character}`} className="h-[1.2em] leading-[1.2em]">
              {character}
            </span>
          );
        })}
      </span>
    </span>
  );
}

export function useMoney(): (minor: number) => string {
  const fmt = useFormatter();
  return (minor) => fmt.amount(Math.round(minor), { currency: BASE_CURRENCY, isWhole: true });
}

/** "CHF +51'930", as every signed change is written. */
export function useSignedMoney(): (minor: number) => string {
  const fmt = useFormatter();
  return (minor) => {
    const sign = minor > 0 ? '+' : minor < 0 ? '-' : '';
    return `${BASE_CURRENCY} ${sign}${fmt.amount(Math.abs(Math.round(minor)), { isWhole: true })}`;
  };
}

export const LINK_CLASS = 'border-b border-dotted border-muted hover:border-solid hover:border-ink';

interface ProtoHeaderProps {
  data: ProtoData;
  children: ReactNode;
}

/** The title, the dates, and the Period as a segmented control whose selection slides. */
export function ProtoPage({ data, children }: ProtoHeaderProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const current = data.periods.find((period) => period.isCurrent)?.id ?? null;
  const [chosen, choose] = useOptimistic(current);
  const id = useId();
  return (
    <section className="flex flex-col gap-5 pb-20">
      <header className="sticky top-0 z-30 -mx-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-paper px-1 py-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className={PAGE_TITLE_CLASS}>Analytics</h1>
          <p className="text-xs text-muted">{data.dates}</p>
        </div>
        <nav aria-label="Period" className="flex rounded-lg border border-rule p-0.5">
          {data.periods.map((period) => {
            const isOn = period.id === chosen;
            return (
              <Link
                key={period.id}
                href={period.href}
                scroll={false}
                aria-current={isOn || undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  startTransition(() => {
                    choose(period.id);
                    router.push(period.href, { scroll: false });
                  });
                }}
                className={`touch-target relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${isOn ? 'text-on-ink' : 'text-ink-soft hover:text-ink'}`}
              >
                {isOn && (
                  <motion.span
                    layoutId={`period-${id}`}
                    transition={SPRING}
                    className="absolute inset-0 rounded-md bg-ink"
                  />
                )}
                <span className="relative">{period.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>
      <div
        aria-busy={isPending || undefined}
        className={`transition-opacity duration-200 ${isPending ? 'opacity-50' : ''}`}
      >
        {children}
      </div>
    </section>
  );
}

/** A line through points in a 100 × 100 box, flat at each point, so it never overshoots a value. */
export function linePath(points: readonly { x: number; y: number }[]): string {
  return points
    .map(({ x, y }, i) => {
      const before = points[i - 1];
      if (!before) return `M${x},${y}`;
      const middle = (before.x + x) / 2;
      return `C${middle},${before.y} ${middle},${y} ${x},${y}`;
    })
    .join(' ');
}

export interface Range {
  low: number;
  high: number;
}

/** The values' range, a little roomier. */
export function rangeOf(values: readonly number[], room = 0.12): Range {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const space = (high - low || Math.abs(high) || 1) * room;
  return { low: low - space, high: high + space };
}

/** Where a value stands in a range, from 0 at the top to 100 at the foot. */
export const heightIn = ({ low, high }: Range, value: number): number =>
  ((high - value) / (high - low || 1)) * 100;
