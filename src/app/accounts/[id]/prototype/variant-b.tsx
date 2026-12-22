'use client';

/** PROTOTYPE: variant B, Bento. */
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { BACKDROP_CLASS, BADGE_CLASS, GHOST_BUTTON_CLASS } from '@/components/surface';
import { classificationKindClass } from '@/app/transactions/transaction-display';
import { periodDates } from '@/lib/analytics/period';
import type { Ledger, LedgerTransactionRow } from '@/server/services/accounts/ledger';
import { classificationText } from '../ledger-display';
import {
  balancePaths,
  daysOf,
  isStatement,
  isTransaction,
  spendingBy,
  W,
  type Total,
} from './model';
import { EASE, Header, RollingAmount, useAmount, usePeriod, type VariantProps } from './shared';

interface Tile {
  id: string;
  title: string;
  /** Its columns and rows on the grid. */
  span: string;
  isWarning?: boolean;
  glance: ReactNode;
  detail: ReactNode;
}

const GROW = { type: 'spring', stiffness: 320, damping: 34 } as const;

export function VariantB({ ledger, notices }: VariantProps) {
  const { control, isPending } = usePeriod(ledger);
  const [openId, setOpenId] = useState<string | null>(null);
  const tiles = useTiles(ledger, notices);
  const open = tiles.find((tile) => tile.id === openId);
  return (
    <div className="flex flex-col gap-5 pb-20">
      <Header ledger={ledger}>{control}</Header>
      <div
        className={`grid grid-cols-1 gap-3 transition-opacity sm:grid-cols-6 lg:grid-cols-12 lg:auto-rows-[9.5rem] ${isPending ? 'opacity-60' : ''}`}
      >
        {tiles.map((tile) => (
          <motion.section
            key={tile.id}
            layoutId={`tile-${tile.id}`}
            transition={GROW}
            whileHover={{ y: -2 }}
            style={{ borderRadius: 10 }}
            aria-labelledby={`${tile.id}-title`}
            className={`group relative flex min-h-38 flex-col overflow-hidden border bg-surface p-4 ${tile.isWarning ? 'border-warning-rule' : 'border-rule hover:border-rule-strong'} ${tile.span}`}
          >
            <h2 id={`${tile.id}-title`} className="text-sm font-medium text-muted">
              <button
                type="button"
                data-tile={tile.id}
                aria-haspopup="dialog"
                onClick={() => setOpenId(tile.id)}
                className="after:absolute after:inset-0 after:cursor-zoom-in"
              >
                {tile.title}
              </button>
            </h2>
            <span
              aria-hidden
              className="absolute top-3.5 right-4 text-muted opacity-0 transition-opacity group-hover:opacity-100"
            >
              ↗
            </span>
            <div className="mt-2 flex min-h-0 flex-1 flex-col">{tile.glance}</div>
          </motion.section>
        ))}
      </div>
      <AnimatePresence>
        {open && (
          <OpenTile
            key={open.id}
            tile={open}
            onClose={() => {
              setOpenId(null);
              document.querySelector<HTMLElement>(`[data-tile="${open.id}"]`)?.focus();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/** A tile grown over the page: the same surface, now holding the detail. */
function OpenTile({ tile, onClose }: { tile: Tile; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const isStill = useReducedMotion();
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center p-4 sm:p-8"
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <motion.div
        aria-hidden
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`absolute inset-0 ${BACKDROP_CLASS}`}
      />
      <motion.section
        layoutId={isStill ? undefined : `tile-${tile.id}`}
        transition={GROW}
        style={{ borderRadius: 10 }}
        role="dialog"
        aria-modal="true"
        aria-label={tile.title}
        className="relative flex max-h-full w-full max-w-5xl flex-col overflow-hidden border border-rule-strong bg-surface shadow-2xl"
      >
        <motion.div
          layout="position"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { delay: 0.12, duration: 0.25 } }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          className="flex min-h-0 flex-col"
        >
          <header className="flex items-center justify-between border-b border-rule px-5 py-3">
            <h2 className="font-display text-xl tracking-tight">{tile.title}</h2>
            <button ref={closeRef} type="button" onClick={onClose} className={GHOST_BUTTON_CLASS}>
              Close
            </button>
          </header>
          <div className="overflow-y-auto overscroll-contain p-5">{tile.detail}</div>
        </motion.div>
      </motion.section>
    </div>
  );
}

/** The page's questions, one a tile. */
function useTiles(ledger: Ledger, notices: ReactNode): Tile[] {
  const amount = useAmount(ledger);
  const fmt = useFormatter();
  const days = useMemo(() => daysOf(ledger), [ledger]);
  const transactions = ledger.rows.filter(isTransaction);
  const categories = spendingBy(ledger, (row) => classificationText(row.classification));
  const payees = spendingBy(ledger, (row) => row.name || '(no description)');
  const checks = ledger.rows.filter(isStatement).toReversed();
  const mismatches = checks.filter((check) => check.isMismatch);
  const change = ledger.closing.balanceMinor - ledger.opening.balanceMinor;
  const net = ledger.moneyInMinor + ledger.moneyOutMinor;

  return [
    {
      id: 'balance',
      title: 'Balance',
      span: 'sm:col-span-6 lg:col-span-7 lg:row-span-2',
      glance: (
        <>
          <p className="font-display text-5xl leading-none tracking-tight">
            <RollingAmount text={amount(ledger.closing.balanceMinor)} />
          </p>
          <p className="mt-2 text-sm text-muted tabular-nums">
            {change > 0 && '+'}
            {amount(change)} since {fmt.date(ledger.opening.date)}
          </p>
          <BalanceArea days={days} className="-mx-4 mt-3 -mb-4 min-h-28 flex-1" />
        </>
      ),
      detail: (
        <div className="flex flex-col gap-5">
          <BalanceArea days={days} className="h-64" />
          <MonthTable ledger={ledger} />
        </div>
      ),
    },
    {
      id: 'flow',
      title: 'Money in and out',
      span: 'sm:col-span-6 lg:col-span-5 lg:row-span-2',
      glance: (
        <>
          <p className="font-display text-3xl leading-none tracking-tight">
            <RollingAmount text={`${net > 0 ? '+' : ''}${amount(net)}`} />
          </p>
          <p className="mt-2 text-sm text-muted tabular-nums">
            In {amount(ledger.moneyInMinor)} · Out {amount(ledger.moneyOutMinor)}
          </p>
          <MonthBars ledger={ledger} className="mt-4 min-h-28 flex-1" />
        </>
      ),
      detail: (
        <div className="flex flex-col gap-5">
          <MonthBars ledger={ledger} className="h-56" />
          <MonthTable ledger={ledger} />
        </div>
      ),
    },
    {
      id: 'categories',
      title: 'Spending by Category',
      span: 'sm:col-span-3 lg:col-span-4 lg:row-span-2',
      glance: <Ranking totals={categories.slice(0, 6)} amount={amount} />,
      detail: <Drill totals={categories} amount={amount} />,
    },
    {
      id: 'payees',
      title: 'Largest Payees',
      span: 'sm:col-span-3 lg:col-span-4 lg:row-span-2',
      glance: <Ranking totals={payees.slice(0, 6)} amount={amount} />,
      detail: <Drill totals={payees} amount={amount} />,
    },
    {
      id: 'checks',
      title: 'Statement balances',
      span: 'sm:col-span-6 lg:col-span-4 lg:row-span-2',
      isWarning: mismatches.length > 0,
      glance: (
        <>
          <p className="font-display text-3xl leading-none tracking-tight tabular-nums">
            {checks.length - mismatches.length} of {checks.length}
            <span className="ml-2 font-sans text-sm tracking-normal text-muted [font-variation-settings:normal]">
              agree
            </span>
          </p>
          <ul className="mt-4 flex flex-col gap-2.5 text-sm">
            {checks.slice(0, 4).map((check) => (
              <li key={check.date} className="flex items-center justify-between gap-3">
                <span className="text-muted tabular-nums">{fmt.date(check.date)}</span>
                <span className={check.isMismatch ? BADGE_CLASS.warning : BADGE_CLASS.neutral}>
                  {check.isMismatch ? `Differs by ${amount(check.differenceMinor)}` : 'Agrees'}
                </span>
              </li>
            ))}
          </ul>
        </>
      ),
      detail: (
        <div className="flex flex-col gap-4 text-sm">
          {notices}
          <ul className="divide-y divide-rule">
            {checks.map((check) => (
              <li key={check.date} className="grid grid-cols-3 gap-4 py-2 tabular-nums">
                <span className="text-muted">{fmt.date(check.date)}</span>
                <span className="text-right">Bank {amount(check.balanceMinor)}</span>
                <span className={`text-right ${check.isMismatch ? 'text-warning' : ''}`}>
                  Computed {amount(check.computedMinor)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'ledger',
      title: 'Ledger',
      span: 'sm:col-span-6 lg:col-span-12 lg:row-span-2',
      glance: (
        <>
          <p className="mb-1 text-xs text-muted">
            Latest of {transactions.length} Transactions, {periodDates(ledger.period)}
          </p>
          <Rows rows={transactions.slice(-6).toReversed()} amount={amount} isQuiet />
        </>
      ),
      detail: <Rows rows={transactions.toReversed()} amount={amount} />,
    },
  ];
}

function BalanceArea({ days, className }: { days: ReturnType<typeof daysOf>; className: string }) {
  const { line, area } = useMemo(() => balancePaths(days, 120), [days]);
  const morph = useReducedMotion() ? { duration: 0 } : { duration: 0.7, ease: EASE };
  return (
    <svg viewBox={`0 0 ${W} 120`} preserveAspectRatio="none" aria-hidden className={className}>
      <motion.path
        initial={false}
        animate={{ d: area }}
        transition={morph}
        className="fill-ramp-5/30"
      />
      <motion.path
        initial={false}
        animate={{ d: line }}
        transition={morph}
        fill="none"
        strokeWidth={1.75}
        vectorEffect="non-scaling-stroke"
        className="stroke-ramp-2"
      />
    </svg>
  );
}

/** Each month's money in above the line and money out below it, on one scale. */
function MonthBars({ ledger, className }: { ledger: Ledger; className: string }) {
  const fmt = useFormatter();
  const { months } = ledger;
  const most = Math.max(1, ...months.flatMap((m) => [m.moneyInMinor, -m.moneyOutMinor]));
  const grow = { duration: 0.6, ease: EASE };
  return (
    <div aria-hidden className={`flex gap-1.5 ${className}`}>
      {months.map((month) => (
        <div
          key={month.key}
          title={fmt.period(month.key)}
          className="flex min-w-0 flex-1 flex-col divide-y divide-rule-strong"
        >
          <div className="flex flex-1 items-end">
            <motion.div
              initial={false}
              animate={{ scaleY: month.moneyInMinor / most }}
              transition={grow}
              className="h-full w-full origin-bottom bg-positive/80"
            />
          </div>
          <div className="flex flex-1">
            <motion.div
              initial={false}
              animate={{ scaleY: -month.moneyOutMinor / most }}
              transition={grow}
              className="h-full w-full origin-top bg-ramp-4"
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function MonthTable({ ledger }: { ledger: Ledger }) {
  const fmt = useFormatter();
  const amount = useAmount(ledger);
  const cell = 'py-2 text-right tabular-nums';
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-muted">
        <tr>
          <th className="py-2 text-left font-medium">Month</th>
          <th className="text-right font-medium">Money in</th>
          <th className="text-right font-medium">Money out</th>
          <th className="text-right font-medium">Closing balance</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-rule border-t border-rule">
        {ledger.months.toReversed().map((month) => (
          <tr key={month.key}>
            <th scope="row" className="py-2 text-left font-medium">
              {fmt.period(month.key)}
            </th>
            <td className={`${cell} text-positive`}>{amount(month.moneyInMinor)}</td>
            <td className={cell}>{amount(month.moneyOutMinor)}</td>
            <td className={cell}>{amount(month.closing.balanceMinor)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface RankingProps {
  totals: readonly Total[];
  amount: (minor: number) => string;
  selected?: string;
  onSelect?: (name: string) => void;
}

function Ranking({ totals, amount, selected, onSelect }: RankingProps) {
  const most = totals[0]?.minor ?? -1;
  return (
    <ol className="flex flex-col gap-2.5 text-sm">
      {totals.map((total) => {
        const line = (
          <>
            <span className="flex w-full justify-between gap-3">
              <span className="truncate">{total.name}</span>
              <span className="tabular-nums">{amount(total.minor)}</span>
            </span>
            <span className="mt-1 block h-1 w-full bg-sunken">
              <motion.span
                initial={false}
                animate={{ scaleX: total.minor / most }}
                transition={{ duration: 0.6, ease: EASE }}
                className={`block h-full origin-left ${total.name === selected ? 'bg-accent' : 'bg-ramp-3'}`}
              />
            </span>
          </>
        );
        return (
          <li key={total.name}>
            {onSelect ? (
              <button
                type="button"
                aria-pressed={total.name === selected}
                onClick={() => onSelect(total.name)}
                className="block w-full rounded-md p-1 text-left hover:bg-sunken"
              >
                {line}
              </button>
            ) : (
              line
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Totals on the left, the Transactions behind the chosen one on the right. */
function Drill({ totals, amount }: Pick<RankingProps, 'totals' | 'amount'>) {
  const [name, setName] = useState(totals[0]?.name);
  const chosen = totals.find((total) => total.name === name) ?? totals[0];
  if (!chosen) return <p className="text-sm text-muted">No money out in this Period.</p>;
  return (
    <div className="grid items-start gap-6 md:grid-cols-[2fr_3fr]">
      <Ranking totals={totals} amount={amount} selected={chosen.name} onSelect={setName} />
      <motion.div
        key={chosen.name}
        initial={{ opacity: 0, x: 12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.25, ease: EASE }}
      >
        <h3 className="mb-1 font-medium">
          {chosen.name}{' '}
          <span className="text-sm font-normal text-muted">{chosen.rows.length} Transactions</span>
        </h3>
        <Rows rows={chosen.rows.toReversed()} amount={amount} />
      </motion.div>
    </div>
  );
}

interface RowsProps {
  rows: readonly LedgerTransactionRow[];
  amount: (minor: number) => string;
  /** On a tile, where a click opens the tile, the names are plain text. */
  isQuiet?: boolean;
}

function Rows({ rows, amount, isQuiet }: RowsProps) {
  const fmt = useFormatter();
  return (
    <ul className="divide-y divide-rule text-sm">
      {rows.map((row) => (
        <li key={row.id} className="flex items-baseline gap-4 py-2">
          <span className="w-20 shrink-0 text-muted tabular-nums">{fmt.date(row.date)}</span>
          <span className="min-w-0 flex-1 truncate font-medium">
            {isQuiet ? (
              row.name
            ) : (
              <Link href={`/transactions/${row.id}`} className="hover:underline">
                {row.name || '(no description)'}
              </Link>
            )}
          </span>
          <span
            className={`hidden min-w-0 truncate lg:block ${classificationKindClass(row.classification.kind)}`}
          >
            {classificationText(row.classification)}
          </span>
          <span
            className={`w-24 shrink-0 text-right font-medium tabular-nums ${row.amountMinor > 0 ? 'text-positive' : ''}`}
          >
            {amount(row.amountMinor)}
          </span>
        </li>
      ))}
    </ul>
  );
}
