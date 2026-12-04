/*
 * PROTOTYPE: throwaway. Four layouts of a Payees list row, switchable with `?variant=` on
 * /payees (see .claude/skills/prototype/UI.md). Question: how should the left section show a
 * Payee's name, its Payee total and its sparkline so all three read well?
 *
 *   current  today's row: name, then sparkline and amount squeezed on the right (18rem)
 *   stacked  two lines: the full-width name, then the amount and a stretched sparkline (20rem)
 *   table    a wider list in aligned columns under a header: name | 12 months | total (28rem)
 *   tile     a mini card per Payee: name, a large amount, a full-width sparkline (20rem)
 *
 * Kept out of production code: fold the winner into payee-list.tsx, then delete this file.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import type { Formatter } from '@/lib/format';
import { logoUrl } from '@/lib/website';
import type { Payee, PayeeTotal } from '@/server/services/payees';
import { payeeSparkline, type PayeeSparklineMonth } from './payee-sparkline';
import { PayeeSparklineMark } from './payee-sparkline-mark';
import type { PayeeSort } from './sort';
import { payeeHref, payeeTotalText } from './view';

export const PAYEE_ROW_VARIANTS = [
  { key: 'current', name: 'Current row' },
  { key: 'stacked', name: 'Two-line row' },
  { key: 'table', name: 'Aligned columns' },
  { key: 'tile', name: 'Mini tiles' },
] as const;

export type PayeeRowVariant = (typeof PAYEE_ROW_VARIANTS)[number]['key'];

export const PAYEE_ROW_VARIANT_COOKIE = 'prototype-payee-row';

export function parsePayeeRowVariant(value: unknown): PayeeRowVariant {
  return PAYEE_ROW_VARIANTS.find((variant) => variant.key === value)?.key ?? 'current';
}

/** The page's master / detail grid: each variant asks for its own list width. */
export const PAYEE_GRID_CLASS: Record<PayeeRowVariant, string> = {
  current: 'md:grid-cols-[16rem_1fr] lg:grid-cols-[18rem_1fr]',
  stacked: 'md:grid-cols-[18rem_1fr] lg:grid-cols-[20rem_1fr]',
  table: 'md:grid-cols-[22rem_1fr] lg:grid-cols-[28rem_1fr]',
  tile: 'md:grid-cols-[18rem_1fr] lg:grid-cols-[20rem_1fr]',
};

export interface PrototypeRowProps {
  payee: Payee;
  total: PayeeTotal | undefined;
  fmt: Formatter;
  location: { payeeId?: string; query: string; sort: PayeeSort };
}

const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
  vectorEffect: 'non-scaling-stroke',
} as const;

/** The list's sparkline, at any size the variant gives it (`className` sets width and height). */
function Sparkline({
  months,
  isActive,
  className,
}: {
  months: readonly PayeeSparklineMonth[];
  isActive: boolean;
  className: string;
}) {
  const shape = payeeSparkline(months);
  if (!shape) return null;
  const hollow = isActive ? 'bg-ink' : 'bg-surface group-hover:bg-sunken';
  return (
    <span
      aria-hidden
      className={`relative block shrink-0 ${isActive ? '' : 'text-ink-soft'} ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
      >
        <line
          x1={0}
          x2={100}
          y1={shape.zeroY}
          y2={shape.zeroY}
          className="stroke-rule"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        {shape.solid && <path d={shape.solid} {...STROKE} />}
        {shape.partial && <path d={shape.partial} {...STROKE} strokeDasharray="2 2" />}
      </svg>
      <span
        className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-current ${
          shape.last.isToDate ? hollow : 'bg-current'
        }`}
        style={{ left: `${shape.last.x}%`, top: `${shape.last.y}%` }}
      />
    </span>
  );
}

function rowState(props: PrototypeRowProps) {
  const { payee, total, location } = props;
  const isActive = payee.id === location.payeeId;
  return {
    isActive,
    months: total?.totalMinor == null ? null : total.months,
    href: payeeHref(payee.id, location.query, location.sort),
    amount: payeeTotalText(total?.totalMinor ?? null, props.fmt),
  };
}

/** A: today's row, for comparison. */
function CurrentRow(props: PrototypeRowProps) {
  const { payee } = props;
  const { isActive, months, href, amount } = rowState(props);
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={isActive ? 'page' : undefined}
      className={`group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
        isActive ? 'bg-ink text-on-ink' : 'hover:bg-sunken'
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Logo name={payee.name} logoUrl={logoUrl(payee.website)} size="sm" />
        <span className="truncate">{payee.name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        {months && <PayeeSparklineMark months={months} isActive={isActive} />}
        <span className={`text-xs tabular-nums ${isActive ? 'opacity-70' : 'text-muted'}`}>
          {amount}
        </span>
      </span>
    </Link>
  );
}

/** B: the name gets the whole first line; the amount and a wide sparkline share the second. */
function StackedRow(props: PrototypeRowProps) {
  const { payee, total } = props;
  const { isActive, months, href, amount } = rowState(props);
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={isActive ? 'page' : undefined}
      className={`group grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-0.5 rounded-lg px-2 py-2 ${
        isActive ? 'bg-ink text-on-ink' : 'hover:bg-sunken'
      }`}
    >
      <span className="row-span-2">
        <Logo name={payee.name} logoUrl={logoUrl(payee.website)} />
      </span>
      <span className="truncate text-sm font-medium">{payee.name}</span>
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={`shrink-0 text-xs font-semibold tabular-nums ${isActive ? '' : 'text-ink-soft'}`}
        >
          {amount}
        </span>
        {months ? (
          <Sparkline months={months} isActive={isActive} className="h-4 min-w-0 flex-1" />
        ) : (
          <span className={`text-xs ${isActive ? 'opacity-70' : 'text-muted'}`}>
            No activity in 12 months
          </span>
        )}
        {total && total.transactionCount > 0 && (
          <span
            className={`shrink-0 text-[11px] tabular-nums ${isActive ? 'opacity-70' : 'text-muted'}`}
          >
            {total.transactionCount}×
          </span>
        )}
      </span>
    </Link>
  );
}

/** The table variant's column grid, shared by its header and rows so they line up. */
export const TABLE_COLUMNS = 'grid grid-cols-[minmax(0,1fr)_5.5rem_7.5rem] items-center gap-3';

/** C: a wider list, read as a table: the name, its 12 months, its total, each in a column. */
function TableRow(props: PrototypeRowProps) {
  const { payee } = props;
  const { isActive, months, href, amount } = rowState(props);
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={isActive ? 'page' : undefined}
      className={`group ${TABLE_COLUMNS} rounded-lg px-2 py-1.5 text-sm ${
        isActive ? 'bg-ink text-on-ink' : 'hover:bg-sunken'
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Logo name={payee.name} logoUrl={logoUrl(payee.website)} size="sm" />
        <span className="truncate">{payee.name}</span>
      </span>
      <span className="flex h-6 items-center">
        {months && <Sparkline months={months} isActive={isActive} className="h-5 w-full" />}
      </span>
      <span className="text-right font-medium whitespace-nowrap tabular-nums">{amount}</span>
    </Link>
  );
}

/** C's header row, above the list. */
export function TableHeader() {
  return (
    <div className={`${TABLE_COLUMNS} border-b border-rule px-2 pb-1.5 text-xs text-muted`}>
      <span>Payee</span>
      <span>12 months</span>
      <span className="text-right">Total</span>
    </div>
  );
}

/** D: each Payee its own small card: the amount as the headline, the sparkline across the foot. */
function TileRow(props: PrototypeRowProps) {
  const { payee, total } = props;
  const { isActive, months, href, amount } = rowState(props);
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={isActive ? 'page' : undefined}
      className={`group flex flex-col gap-1.5 rounded-lg border px-3 pt-2.5 pb-2 ${
        isActive
          ? 'border-ink bg-ink text-on-ink'
          : 'border-rule bg-surface/40 hover:border-rule-strong hover:bg-sunken'
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Logo name={payee.name} logoUrl={logoUrl(payee.website)} size="sm" />
        <span className="truncate text-sm font-medium">{payee.name}</span>
        {total && total.transactionCount > 0 && (
          <span
            className={`ml-auto shrink-0 text-[11px] ${isActive ? 'opacity-70' : 'text-muted'}`}
          >
            {total.transactionCount} in 12 mo
          </span>
        )}
      </span>
      <span className="font-display text-lg leading-tight font-semibold tabular-nums">
        {amount}
      </span>
      {months ? (
        <Sparkline months={months} isActive={isActive} className="h-7 w-full" />
      ) : (
        <span className={`text-xs ${isActive ? 'opacity-70' : 'text-muted'}`}>
          No activity in 12 months
        </span>
      )}
    </Link>
  );
}

export const PAYEE_ROW: Record<PayeeRowVariant, (props: PrototypeRowProps) => ReactNode> = {
  current: CurrentRow,
  stacked: StackedRow,
  table: TableRow,
  tile: TileRow,
};

/** The gap between rows: tiles need air, the rest stay dense. */
export const PAYEE_ROW_GAP: Record<PayeeRowVariant, string> = {
  current: 'gap-0.5',
  stacked: 'gap-0.5',
  table: 'gap-0',
  tile: 'gap-2',
};
