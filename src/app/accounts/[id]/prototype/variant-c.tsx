'use client';

/** PROTOTYPE: variant C, Month desk. */
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS, INPUT_CLASS, KEY_HINT_CLASS } from '@/components/surface';
import { classificationKindClass } from '@/app/transactions/transaction-display';
import type {
  Ledger,
  LedgerMonth,
  LedgerRow,
  LedgerTransactionRow,
} from '@/server/services/accounts/ledger';
import { classificationText, monthNote } from '../ledger-display';
import { isTransaction } from './model';
import { EASE, Header, RollingAmount, useAmount, usePeriod, type VariantProps } from './shared';

const FILTERS = {
  all: { label: 'All', test: () => true },
  in: { label: 'Money in', test: (row: LedgerTransactionRow) => row.amountMinor > 0 },
  out: { label: 'Money out', test: (row: LedgerTransactionRow) => row.amountMinor < 0 },
  transfers: {
    label: 'Transfers',
    test: (row: LedgerTransactionRow) => row.classification.kind === 'transfer',
  },
  unclassified: {
    label: 'Unclassified',
    test: (row: LedgerTransactionRow) => row.classification.kind === 'unclassified',
  },
} as const;
type FilterKey = keyof typeof FILTERS;

const SNAP = { type: 'spring', stiffness: 500, damping: 42 } as const;

export function VariantC({ ledger, notices }: VariantProps) {
  const { control, isPending } = usePeriod(ledger);
  const { months } = ledger;
  const [picked, setPicked] = useState<string | null>(null);
  /** Which way the desk moves: 1 to a later month, -1 to an earlier one. */
  const [direction, setDirection] = useState(1);
  const latest = months.findLastIndex((month) => month.rows.length > 0);
  const found = months.findIndex((month) => month.key === picked);
  const at = found === -1 ? Math.max(0, latest) : found;
  const month = months[at]!;

  const go = (index: number) => {
    const next = months[index];
    if (!next || index === at) return;
    setDirection(index > at ? 1 : -1);
    setPicked(next.key);
  };
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest('input, select, dialog, [role="dialog"]')
      )
        return;
      if (event.key === '[') go(at - 1);
      if (event.key === ']') go(at + 1);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="flex flex-col gap-5 pb-20">
      <Header ledger={ledger}>{control}</Header>
      {notices}
      <div
        className={`grid items-start gap-6 transition-opacity lg:grid-cols-[17rem_minmax(0,1fr)] ${isPending ? 'opacity-60' : ''}`}
      >
        <Rail ledger={ledger} at={at} onPick={go} />
        <div className="min-w-0 overflow-x-clip">
          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={month.key}
              custom={direction}
              variants={{
                enter: (way: number) => ({ y: way * 28, opacity: 0 }),
                rest: { y: 0, opacity: 1 },
                leave: (way: number) => ({
                  y: way * -16,
                  opacity: 0,
                  transition: { duration: 0.1 },
                }),
              }}
              initial="enter"
              animate="rest"
              exit="leave"
              transition={{ duration: 0.28, ease: EASE }}
            >
              <Desk ledger={ledger} month={month} previous={months[at - 1]} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

interface RailProps {
  ledger: Ledger;
  at: number;
  onPick: (index: number) => void;
}

/** Every month, latest on top, as the move from its opening to its closing balance on one scale. */
function Rail({ ledger, at, onPick }: RailProps) {
  const fmt = useFormatter();
  const amount = useAmount(ledger);
  const { months, opening } = ledger;
  const closings = [opening.balanceMinor, ...months.map((month) => month.closing.balanceMinor)];
  const low = Math.min(...closings);
  const span = Math.max(1, Math.max(...closings) - low);
  return (
    <nav aria-label="Months" className="min-w-0 lg:sticky lg:top-3">
      <ol className="flex snap-x gap-1 overflow-x-auto pb-2 lg:max-h-[calc(100dvh-6rem)] lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:pb-0">
        {months
          .map((month, index) => ({ month, index }))
          .toReversed()
          .map(({ month, index }) => {
            const start = closings[index]!;
            const end = closings[index + 1]!;
            const isOpen = index === at;
            return (
              <li key={month.key} className="w-44 shrink-0 snap-start lg:w-auto">
                <button
                  type="button"
                  aria-current={isOpen ? 'true' : undefined}
                  onClick={() => onPick(index)}
                  className="relative w-full rounded-md px-3 py-2 text-left text-sm hover:bg-sunken"
                >
                  {isOpen && (
                    <motion.span
                      layoutId="open-month"
                      transition={SNAP}
                      style={{ borderRadius: 6 }}
                      className="absolute inset-0 bg-accent-tint"
                    />
                  )}
                  <span className="relative flex justify-between gap-2">
                    <span className="font-medium">{fmt.period(month.key)}</span>
                    <span className="tabular-nums">
                      {end > start && '+'}
                      {amount(end - start)}
                    </span>
                  </span>
                  <span aria-hidden className="relative mt-1.5 block h-1.5 rounded-full bg-rule">
                    <motion.span
                      initial={false}
                      animate={{
                        left: `${((Math.min(start, end) - low) / span) * 100}%`,
                        width: `${Math.max(1.5, (Math.abs(end - start) / span) * 100)}%`,
                      }}
                      transition={{ duration: 0.5, ease: EASE }}
                      className={`absolute inset-y-0 rounded-full ${end >= start ? 'bg-ramp-2' : 'bg-ramp-below'}`}
                    />
                  </span>
                </button>
              </li>
            );
          })}
      </ol>
      <p className="mt-2 hidden px-3 text-xs text-muted lg:block">
        <kbd className={KEY_HINT_CLASS}>[</kbd> earlier, <kbd className={KEY_HINT_CLASS}>]</kbd>{' '}
        later. Bars: from opening to closing balance.
      </p>
    </nav>
  );
}

interface DeskProps {
  ledger: Ledger;
  month: LedgerMonth;
  previous: LedgerMonth | undefined;
}

/** One month: its balance as a sum, then its rows, filtered in place and opened in place. */
function Desk({ ledger, month, previous }: DeskProps) {
  const fmt = useFormatter();
  const amount = useAmount(ledger);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const transactions = month.rows.filter(isTransaction);
  const words = query.trim().toLowerCase();
  const matches = (row: LedgerTransactionRow) =>
    FILTERS[filter].test(row) &&
    `${row.name} ${classificationText(row.classification)}`.toLowerCase().includes(words);
  const isNarrowed = filter !== 'all' || words !== '';
  // Checks and the opening balance belong to the whole month, not to a selection of it.
  const rows = month.rows.filter((row) => (isTransaction(row) ? matches(row) : !isNarrowed));
  const shown = rows.filter(isTransaction);
  const sum = shown.reduce((total, row) => total + row.amountMinor, 0);
  const opening = previous?.closing.balanceMinor ?? ledger.opening.balanceMinor;
  const opened = month.rows.find((row) => row.kind === 'accountOpening')?.amountMinor ?? 0;

  return (
    <section aria-label={fmt.period(month.key)} className="flex flex-col gap-4">
      <header>
        <h2 className="font-display text-3xl tracking-tight">
          {fmt.period(month.key)}
          {monthNote(month) && (
            <span className="ml-2 font-sans text-sm tracking-normal text-muted [font-variation-settings:normal]">
              {monthNote(month)}
            </span>
          )}
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-rule bg-rule sm:grid-cols-4">
          <Term label="Opening balance" text={amount(opening + opened)} />
          <Term label="Money in" text={amount(month.moneyInMinor)} tone="text-positive" sign="+" />
          <Term label="Money out" text={amount(-month.moneyOutMinor)} sign="−" />
          <Term label="Closing balance" text={amount(month.closing.balanceMinor)} sign="=" />
        </dl>
      </header>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1">
          {(Object.keys(FILTERS) as FilterKey[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === filter}
              onClick={() => setFilter(key)}
              className={`relative rounded-full px-3 py-1 text-xs font-medium ${key === filter ? 'text-accent-ink' : 'text-ink-soft hover:text-ink'}`}
            >
              {key === filter && (
                <motion.span
                  layoutId="filter"
                  transition={SNAP}
                  style={{ borderRadius: 999 }}
                  className="absolute inset-0 bg-accent-tint"
                />
              )}
              <span className="relative">
                {FILTERS[key].label}{' '}
                <span className="tabular-nums">
                  {transactions.filter(FILTERS[key].test).length}
                </span>
              </span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Find in this month"
          placeholder="Find in this month"
          className={`${INPUT_CLASS} w-full sm:w-40`}
        />
        <p aria-live="polite" className="ml-auto text-sm text-muted">
          {shown.length} shown, <RollingAmount text={amount(sum)} className="text-ink" />
        </p>
      </div>

      <motion.ul layout="size" className="border-t border-rule text-sm">
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map((row, index) => {
            const id = isTransaction(row) ? row.id : `${row.kind}-${row.date}`;
            const isNewDay = rows[index - 1]?.date !== row.date;
            return (
              <motion.li
                key={id}
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={{ duration: 0.3, ease: EASE }}
                className="border-b border-rule bg-paper"
              >
                <DeskRow
                  row={row}
                  date={isNewDay ? fmt.date(row.date) : ''}
                  isOpen={id === openId}
                  onToggle={() => setOpenId(id === openId ? null : id)}
                  ledger={ledger}
                />
              </motion.li>
            );
          })}
        </AnimatePresence>
      </motion.ul>
      {rows.length === 0 && (
        <p className="text-sm text-muted">
          {isNarrowed ? 'No Transactions match.' : 'No Transactions in this month.'}
        </p>
      )}
    </section>
  );
}

interface TermProps {
  label: string;
  text: string;
  tone?: string;
  /** What joins it to the figure before: the balance reads as a sum. */
  sign?: string;
}

function Term({ label, text, tone = '', sign }: TermProps) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`font-display text-xl tracking-tight tabular-nums ${tone}`}>
        {sign && <span className="mr-1.5 text-muted">{sign}</span>}
        {text}
      </dd>
    </div>
  );
}

interface DeskRowProps {
  row: LedgerRow;
  /** Its date, blank under a row of the same day. */
  date: string;
  isOpen: boolean;
  onToggle: () => void;
  ledger: Ledger;
}

const GRID =
  'grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-5 px-2 py-2.5 text-left sm:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,11rem)_7rem]';

function DeskRow({ row, date, isOpen, onToggle, ledger }: DeskRowProps) {
  const amount = useAmount(ledger);
  const day = <span className="text-muted tabular-nums max-sm:col-span-2">{date}</span>;
  if (row.kind === 'gap' || row.kind === 'statementBalance') {
    const isGap = row.kind === 'gap';
    const isWarning = isGap || row.isMismatch;
    return (
      <div className={`${GRID} text-ink-soft`}>
        {day}
        <span>{isGap ? 'Gap: no Import covers these days' : 'Statement balance'}</span>
        <span className="max-sm:hidden">
          <span className={isWarning ? BADGE_CLASS.warning : BADGE_CLASS.neutral}>
            {isGap
              ? 'Gap'
              : row.isMismatch
                ? `Differs by ${amount(row.differenceMinor)}`
                : 'Agrees'}
          </span>
        </span>
        <span className="text-right tabular-nums">{!isGap && amount(row.balanceMinor)}</span>
      </div>
    );
  }
  if (row.kind !== 'transaction') {
    return (
      <div className={GRID}>
        {day}
        <span>{row.kind === 'snapshot' ? 'Balance snapshot' : 'Account opened'}</span>
        <span className="max-sm:hidden" />
        <span className="text-right tabular-nums">{amount(row.amountMinor)}</span>
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className={`${GRID} rounded-md ${isOpen ? 'bg-sunken' : 'hover:bg-sunken'}`}
      >
        {day}
        <span className="truncate font-medium">{row.name || '(no description)'}</span>
        <span
          className={`truncate max-sm:hidden ${classificationKindClass(row.classification.kind)}`}
        >
          {classificationText(row.classification)}
        </span>
        <span
          className={`text-right font-medium tabular-nums ${row.amountMinor > 0 ? 'text-positive' : ''}`}
        >
          {amount(row.amountMinor)}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden"
          >
            <RowDetail row={row} ledger={ledger} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** What the row did to the balance, and the same Payee over the Period. */
function RowDetail({ row, ledger }: { row: LedgerTransactionRow; ledger: Ledger }) {
  const amount = useAmount(ledger);
  const same = ledger.rows.filter(isTransaction).filter((other) => other.name === row.name);
  const total = same.reduce((sum, other) => sum + other.amountMinor, 0);
  return (
    <dl className="flex flex-wrap items-end gap-x-8 gap-y-3 px-2 pt-2 pb-4 sm:pl-[7.25rem]">
      <div>
        <dt className="text-xs text-muted">Balance before and after</dt>
        <dd className="tabular-nums">
          {amount(row.balanceAfterMinor - row.amountMinor)} → {amount(row.balanceAfterMinor)}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted">Same name in this Period</dt>
        <dd className="tabular-nums">
          {same.length} Transactions, {amount(total)}
        </dd>
      </div>
      <Link
        href={`/transactions/${row.id}`}
        className="font-medium text-accent-ink hover:underline"
      >
        Open Transaction
      </Link>
    </dl>
  );
}
