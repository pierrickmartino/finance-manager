'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useId } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { Input } from '@/components/ui/input';
import { BASE_CURRENCY } from '@/lib/currency';
import { transactionCountLabel } from '@/lib/text';
import type { ProtoCategory, ProtoTag } from './model';

export function useMoney() {
  const fmt = useFormatter();
  return (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY });
}

/** The dates a Tag runs over, of all time. */
export function useSpan() {
  const fmt = useFormatter();
  return ({ dates }: ProtoTag) => {
    if (!dates) return 'Unused';
    const { firstDate, lastDate } = dates;
    if (firstDate === lastDate) return fmt.date(firstDate);
    return `${fmt.date(firstDate)} – ${fmt.date(lastDate)}`;
  };
}

interface SegmentsProps<K extends string> {
  label: string;
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}

/** A segmented control whose ink thumb slides to the choice. */
export function Segments<K extends string>({ label, options, value, onChange }: SegmentsProps<K>) {
  const id = useId();
  return (
    <div role="group" aria-label={label} className={SEGMENTED_CONTROL_CLASS}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={option.key === value}
          onClick={() => onChange(option.key)}
          className={`touch-target relative rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
            option.key === value ? 'text-on-ink' : 'text-ink-soft hover:text-ink'
          }`}
        >
          {option.key === value && (
            <motion.span layoutId={id} className="absolute inset-0 rounded-md bg-ink" />
          )}
          <span className="relative">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

export function FilterInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Filter Tags…"
      aria-label="Filter Tags"
      className="w-full sm:w-56"
    />
  );
}

/**
 * A Tag's Categories, each amount a bar. Keyed by Category, so between two Tags a shared Category
 * slides to its new rank and its bar resizes, rather than the list being swapped.
 */
export function CategoryBars({ categories }: { categories: ProtoCategory[] }) {
  const fmt = useFormatter();
  const max = Math.max(1, ...categories.map(({ totalMinor }) => Math.abs(totalMinor)));
  return (
    <ul className="relative flex flex-col">
      <AnimatePresence initial={false} mode="popLayout">
        {categories.map((category) => (
          <motion.li
            key={category.id}
            layout="position"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            <Link href={category.href} className="group flex flex-col gap-1 py-1.5 text-sm">
              <span className="flex items-baseline justify-between gap-4">
                <span
                  className={`min-w-0 truncate ${category.id === 'unclassified' ? 'text-warning' : ''}`}
                >
                  {category.label}
                </span>
                <span className="shrink-0 tabular-nums group-hover:underline">
                  {fmt.amount(category.totalMinor)}
                </span>
              </span>
              <span aria-hidden className="h-1 rounded-full bg-sunken">
                <motion.span
                  className={`block h-full rounded-full ${category.totalMinor > 0 ? 'bg-ramp-below' : 'bg-ramp-3 group-hover:bg-ramp-2'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${(Math.abs(category.totalMinor) / max) * 100}%` }}
                />
              </span>
            </Link>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function RecentList({ tag, limit }: { tag: ProtoTag; limit?: number }) {
  const fmt = useFormatter();
  return (
    <ul aria-label={`Recent Transactions of ${tag.name}`} className="divide-y divide-rule">
      {tag.recent.slice(0, limit).map((transaction, index) => (
        <motion.li
          key={transaction.id}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0, transition: { delay: 0.05 + index * 0.03 } }}
          className="flex items-baseline gap-3 py-2 text-sm"
        >
          <span className="w-20 shrink-0 text-xs text-muted tabular-nums">
            {fmt.date(transaction.date)}
          </span>
          <Link
            href={`/transactions/${transaction.id}`}
            className="min-w-0 flex-1 truncate hover:underline"
          >
            {transaction.description}
          </Link>
          <span className="shrink-0 tabular-nums">
            {fmt.amount(transaction.amountMinor, { currency: transaction.currency })}
          </span>
        </motion.li>
      ))}
    </ul>
  );
}

/** Money out and in behind the total, and what it leaves out. */
export function OutAndIn({ tag }: { tag: ProtoTag }) {
  const fmt = useFormatter();
  return (
    <p className="text-xs text-muted tabular-nums">
      out {fmt.amount(tag.outMinor)} · in {fmt.amount(tag.inMinor)} ·{' '}
      {transactionCountLabel(tag.count)}
      {tag.leftOutCount > 0 && <span className="text-warning"> · {tag.leftOutCount} left out</span>}
    </p>
  );
}

export function TagLinks({ tag }: { tag: ProtoTag }) {
  const link = 'font-medium text-accent-ink hover:underline';
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <Link className={link} href={tag.transactionsHref}>
        All Transactions →
      </Link>
      <Link className={link} href={tag.editHref}>
        Edit Tag
      </Link>
    </p>
  );
}

/** The Tags with nothing to draw, so none goes missing. */
export function NothingCounted({ tags }: { tags: ProtoTag[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span className={GROUP_LABEL_CLASS}>Nothing counted in the Period</span>
      {tags.map((tag) => (
        <Link key={tag.id} href={tag.editHref} className="text-ink-soft hover:underline">
          {tag.name}
        </Link>
      ))}
    </div>
  );
}
