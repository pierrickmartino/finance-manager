'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { isPlainClick } from '@/components/period-segments';
import { BASE_CURRENCY } from '@/lib/currency';
import { logoUrl } from '@/lib/website';
import { blockClass } from './block-class';
import type { SkylineBlock } from './skyline';
import { banksHref, type BankSummary } from './view';

/** How many times a closed column's width the open one takes. */
const OPEN_GROW = 5;
/** The most the blocks span: any width while closed, a bar beside the detail once open. */
const BAR_WIDTH = { closed: '420px', open: '88px' } as const;

interface BankColumnProps {
  summary: BankSummary;
  blocks: readonly SkylineBlock[];
  /** Where the zero line stands, in percent of the plot. */
  zero: number;
  isOpen: boolean;
  /** Another Bank is open. */
  isDimmed: boolean;
  pointedAccount: string | null;
  onToggle: () => void;
  onPoint: (bankId: string | null) => void;
  onPointAccount: (accountId: string | null) => void;
  /** The Bank's detail, when it is open and has room beside its blocks. */
  children: ReactNode;
}

/** A Bank's column: its blocks, its name and total as a link that opens it or closes it again. */
export function BankColumn({
  summary: { bank, activeCount, chfMinor },
  blocks,
  zero,
  isOpen,
  isDimmed,
  pointedAccount,
  onToggle,
  onPoint,
  onPointAccount,
  children,
}: BankColumnProps) {
  const fmt = useFormatter();
  const layout = {
    '--grow': isOpen ? OPEN_GROW : 1,
    '--bar': isOpen ? BAR_WIDTH.open : BAR_WIDTH.closed,
  };
  return (
    <motion.li
      data-bank={bank.id}
      initial={false}
      animate={layout}
      style={layout as CSSProperties}
      className={`group/bank flex min-w-12 flex-1 sm:min-w-20 xl:[flex-grow:var(--grow)] ${isOpen ? 'xl:min-w-[28rem]' : ''}`}
    >
      <Link
        href={banksHref(isOpen ? undefined : bank.id)}
        scroll={false}
        prefetch={false}
        aria-current={isOpen ? 'true' : undefined}
        onClick={(event) => {
          if (!isPlainClick(event)) return;
          event.preventDefault();
          onToggle();
        }}
        onPointerEnter={(event) => event.pointerType === 'mouse' && onPoint(bank.id)}
        onPointerLeave={() => onPoint(null)}
        onFocus={() => onPoint(bank.id)}
        onBlur={() => onPoint(null)}
        className="group flex w-full min-w-0 shrink-0 flex-col self-start rounded-md xl:max-w-[var(--bar)]"
      >
        <span
          aria-hidden
          className={`relative block h-64 w-full rounded-md group-hover:bg-surface sm:h-100 ${isOpen ? 'bg-surface' : ''}`}
        >
          <motion.span
            initial={false}
            animate={{ top: `${zero}%` }}
            className="absolute left-0 -right-2 border-t group-last/bank:right-0 sm:-right-3 border-rule-strong"
          />
          <AnimatePresence initial={false}>
            {blocks.map((block) => {
              const isFaded = pointedAccount ? pointedAccount !== block.accountId : isDimmed;
              return (
                <motion.span
                  key={block.accountId}
                  data-block={block.accountId}
                  initial={{ top: `${zero}%`, height: '0%', opacity: 0 }}
                  animate={{
                    top: `${block.top}%`,
                    height: `${block.height}%`,
                    opacity: isFaded ? 0.35 : 1,
                  }}
                  exit={{ height: '0%', opacity: 0 }}
                  onPointerEnter={() => isOpen && onPointAccount(block.accountId)}
                  onPointerLeave={() => isOpen && onPointAccount(null)}
                  className={`absolute inset-x-0 min-h-0.5 rounded-sm ${blockClass(block)}`}
                />
              );
            })}
          </AnimatePresence>
        </span>
        <span className="mt-3 flex min-w-0 flex-col gap-2">
          <Logo name={bank.name} logoUrl={logoUrl(bank.website)} size="sm" />
          <span className={`truncate text-sm ${isOpen ? 'font-medium' : ''}`}>{bank.name}</span>
          <span className="sr-only">
            {activeCount} Account{activeCount === 1 ? '' : 's'},{' '}
            {fmt.amount(chfMinor, { currency: BASE_CURRENCY })}
          </span>
          <span aria-hidden className="hidden text-xs text-muted tabular-nums sm:block">
            {fmt.amount(chfMinor, { isWhole: true })}
          </span>
        </span>
      </Link>
      <AnimatePresence initial={false} mode="popLayout">
        {children && (
          <motion.div
            key="detail"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            className="hidden min-w-0 flex-1 pl-4 xl:block"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}
