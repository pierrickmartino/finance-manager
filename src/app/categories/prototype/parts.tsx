'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import { transactionCountLabel } from '@/lib/text';
import { categoryTransactionsHref, groupTransactionsHref } from '../category-links';
import { periodDays } from '../edits';
import { categoriesHref } from '../location';
import { averageOf, type ProtoCategory, type ProtoGroup, type ProtoNode } from './model';

export function useMoney() {
  const fmt = useFormatter();
  return (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY });
}

/** An element's width, 0 until it is measured. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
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

interface MiniBarsProps {
  node: ProtoNode;
  /** The Interval to mark in the accent. */
  markedKey?: string;
  onPick?: (index: number) => void;
}

/** A node's Intervals as bars that rise in turn; what runs the other way is only named. */
export function MiniBars({ node, markedKey, onPick }: MiniBarsProps) {
  const money = useMoney();
  const max = Math.max(1, ...node.intervals.map((interval) => interval.value));
  const [pointed, setPointed] = useState<number | null>(null);
  const marked = node.intervals.findIndex((interval) => interval.key === markedKey);
  const shown = node.intervals[pointed ?? (marked >= 0 ? marked : node.intervals.length - 1)];
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted tabular-nums">
        {shown && (
          <>
            {shown.name} · <span className="text-ink">{money(shown.value)}</span>
          </>
        )}
      </p>
      <div className="flex h-24 items-end gap-1 border-b border-rule-strong">
        {node.intervals.map((interval, index) => (
          <button
            key={interval.key}
            type="button"
            aria-label={`${interval.name}: ${money(interval.value)}`}
            onPointerEnter={() => setPointed(index)}
            onPointerLeave={() => setPointed(null)}
            onFocus={() => setPointed(index)}
            onBlur={() => setPointed(null)}
            onClick={() => onPick?.(index)}
            className={`flex h-full max-w-16 min-w-0 flex-1 items-end ${onPick ? '' : 'cursor-default'}`}
          >
            <motion.span
              className={`w-full rounded-t-sm ${interval.isPartial ? 'opacity-55' : ''}`}
              style={{
                background:
                  index === pointed || interval.key === markedKey
                    ? 'var(--color-accent)'
                    : node.color,
              }}
              initial={{ height: 0 }}
              animate={{ height: `${(Math.max(0, interval.value) / max) * 100}%` }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export function RecentList({ category }: { category: ProtoCategory }) {
  const fmt = useFormatter();
  return (
    <ul aria-label={`Recent Transactions of ${category.name}`} className="divide-y divide-rule">
      {category.recent.map((transaction, index) => (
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

const isGroup = (node: ProtoGroup | ProtoCategory): node is ProtoGroup => 'categories' in node;

/** The ways out of a group or Category: its Transactions, and today's page for the edits. */
export function NodeLinks({ node }: { node: ProtoGroup | ProtoCategory }) {
  const days = periodDays(node.intervals);
  const link = 'font-medium text-accent-ink hover:underline';
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <Link
        className={link}
        href={
          isGroup(node)
            ? groupTransactionsHref(node.id, days)
            : categoryTransactionsHref(node.id, days)
        }
      >
        {transactionCountLabel(node.count)} →
      </Link>
      <Link
        className={link}
        href={categoriesHref(
          isGroup(node) ? { groupId: node.id } : { groupId: node.groupId, categoryId: node.id },
        )}
      >
        Manage {node.name}
      </Link>
    </p>
  );
}

/** A Category read closely: its average and bars, then its latest Transactions. */
export function CategoryDetail({ category }: { category: ProtoCategory }) {
  const money = useMoney();
  const average = averageOf(category);
  return (
    <div className="@container">
      <div className="grid gap-x-10 gap-y-6 @2xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          {average !== null && (
            <p className="text-sm text-muted">
              Average of complete Intervals{' '}
              <span className="text-ink tabular-nums">{money(average)}</span>
            </p>
          )}
          <MiniBars node={category} />
          <NodeLinks node={category} />
        </div>
        <div className="min-w-0">
          <h3 className={GROUP_LABEL_CLASS}>Recent Transactions</h3>
          <RecentList category={category} />
        </div>
      </div>
    </div>
  );
}

/** What a picture sized by amount can't draw, so nothing goes missing silently. */
export function NotDrawn({ nodes }: { nodes: readonly ProtoNode[] }) {
  const money = useMoney();
  const left = nodes.filter((node) => node.total <= 0);
  if (left.length === 0) return null;
  return (
    <p className="text-xs text-muted">
      Not drawn:{' '}
      {left
        .map((node) => (node.count > 0 ? `${node.name} (${money(node.total)})` : node.name))
        .join(', ')}
      .
    </p>
  );
}
