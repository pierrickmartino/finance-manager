'use client';

/** PROTOTYPE: variant A, Playhead. */
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS } from '@/components/surface';
import { classificationKindClass } from '@/app/transactions/transaction-display';
import type { Ledger, LedgerRow } from '@/server/services/accounts/ledger';
import { classificationText, monthNote } from '../ledger-display';
import { balancePaths, daysOf, flowPaths, isStatement, scaleOf, W, type Day } from './model';
import { EASE, Header, RollingAmount, useAmount, usePeriod, type VariantProps } from './shared';

const CHART_HEIGHT = 220;
const FLOW_HEIGHT = 64;
const MINI_HEIGHT = 40;
/** Where the reading line sits: just under the compact bar. */
const READING_LINE = 96;

export function VariantA({ ledger, notices }: VariantProps) {
  const fmt = useFormatter();
  const amount = useAmount(ledger);
  const { control, isPending } = usePeriod(ledger);
  const isStill = useReducedMotion();
  const days = useMemo(() => daysOf(ledger), [ledger]);
  const [pointed, setPointed] = useState<string | null>(null);
  const { heroRef, read } = useReading(ledger);

  const playDate = pointed ?? read ?? ledger.closing.date;
  const at = Math.max(
    0,
    days.findIndex((day) => day.date === playDate),
  );
  const day = days[at]!;
  const change = day.balance - ledger.opening.balanceMinor;

  const goTo = (date: string) => {
    const group = [...document.querySelectorAll<HTMLElement>('[data-day]')].find(
      (element) => element.dataset.day! >= date,
    );
    group?.scrollIntoView({ behavior: isStill ? 'auto' : 'smooth' });
  };

  return (
    <div className="flex flex-col gap-6 pb-16">
      <Header ledger={ledger}>{control}</Header>
      {notices}
      <CompactBar days={days} at={at} isShown={read !== null} amount={amount} />

      <section
        ref={heroRef}
        aria-label="Balance over the Period"
        className={`flex flex-col gap-3 ${isPending ? 'opacity-60' : ''} transition-opacity`}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <div>
            <p className="text-sm text-muted">
              Balance on <span className="tabular-nums">{fmt.date(day.date)}</span>
            </p>
            <p className="font-display text-5xl leading-tight tracking-tight sm:text-6xl">
              <RollingAmount text={amount(day.balance)} isTracking={pointed !== null} />
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <Fact
              label={`Since ${fmt.date(ledger.opening.date)}`}
              text={amount(change)}
              isSigned={change > 0}
            />
            <Fact
              label={pointed ? 'Money in that day' : 'Money in'}
              text={amount(pointed ? day.moneyIn : ledger.moneyInMinor)}
            />
            <Fact
              label={pointed ? 'Money out that day' : 'Money out'}
              text={amount(pointed ? day.moneyOut : ledger.moneyOutMinor)}
            />
          </dl>
        </div>
        <Instrument
          ledger={ledger}
          days={days}
          at={at}
          onPoint={setPointed}
          onPick={goTo}
          amount={amount}
        />
      </section>

      <LedgerDays ledger={ledger} reading={pointed ? null : read} onPoint={setPointed} />
    </div>
  );
}

/** The day at the reading line once the chart has scrolled away; null while the chart shows. */
function useReading(ledger: Ledger) {
  const heroRef = useRef<HTMLElement>(null);
  const [read, setRead] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const hero = heroRef.current;
      if (!hero || hero.getBoundingClientRect().bottom > READING_LINE / 2) return setRead(null);
      const groups = [...document.querySelectorAll<HTMLElement>('[data-day]')];
      const next = groups.findIndex(
        (group) => group.getBoundingClientRect().top > READING_LINE + 8,
      );
      const group = groups[next === -1 ? groups.length - 1 : Math.max(0, next - 1)];
      setRead(group?.dataset.day ?? null);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ledger]);
  return { heroRef, read };
}

function Fact({ label, text, isSigned }: { label: string; text: string; isSigned?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium">
        <RollingAmount text={isSigned ? `+${text}` : text} isTracking />
      </dd>
    </div>
  );
}

interface InstrumentProps {
  ledger: Ledger;
  days: readonly Day[];
  at: number;
  onPoint: (date: string | null) => void;
  onPick: (date: string) => void;
  amount: (minor: number) => string;
}

/** The balance over the money in and out, with one playhead: point, drag or use the arrow keys. */
function Instrument({ ledger, days, at, onPoint, onPick, amount }: InstrumentProps) {
  const fmt = useFormatter();
  const morph = useMorph();
  const { line, area } = useMemo(() => balancePaths(days, CHART_HEIGHT), [days]);
  const flow = useMemo(() => flowPaths(days, FLOW_HEIGHT), [days]);
  const y = useMemo(() => scaleOf(days, CHART_HEIGHT), [days]);
  const shareOf = (index: number) => index / Math.max(1, days.length - 1);
  const day = days[at]!;

  const dateAt = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    return days[Math.round(share * (days.length - 1))]!.date;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') return onPick(day.date);
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      PageDown: -30,
      PageUp: 30,
      Home: -at,
      End: days.length - 1 - at,
    };
    const step = steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    onPoint(days[Math.min(days.length - 1, Math.max(0, at + step))]!.date);
  };

  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Day"
        aria-valuemin={0}
        aria-valuemax={days.length - 1}
        aria-valuenow={at}
        aria-valuetext={`${fmt.date(day.date)}: ${amount(day.balance)}`}
        onKeyDown={onKeyDown}
        onBlur={() => onPoint(null)}
        onPointerMove={(event) => onPoint(dateAt(event))}
        onPointerLeave={() => onPoint(null)}
        onClick={() => onPick(day.date)}
        className="relative cursor-crosshair touch-pan-y overflow-x-clip"
      >
        <svg
          viewBox={`0 0 ${W} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden
          className="h-44 w-full overflow-visible border-b border-rule sm:h-56"
        >
          <motion.path
            initial={false}
            animate={{ d: area }}
            transition={morph}
            className="fill-ramp-5/25"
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
        <svg
          viewBox={`0 0 ${W} ${FLOW_HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden
          className="mt-2 h-16 w-full"
        >
          {(['moneyIn', 'moneyOut'] as const).map((side) => (
            <motion.path
              key={side}
              initial={false}
              animate={{ d: flow[side] }}
              transition={morph}
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
              className={side === 'moneyIn' ? 'stroke-positive' : 'stroke-ink-soft'}
            />
          ))}
        </svg>
        {/* The Bank's balances, checked against the computed one on their day. */}
        {ledger.rows.filter(isStatement).map((row) => (
          <span
            key={`${row.source}-${row.date}`}
            title={`Statement balance ${fmt.date(row.date)}${row.isMismatch ? `, differs by ${amount(row.differenceMinor)}` : ', agrees'}`}
            style={{
              left: `${shareOf(days.findIndex((each) => each.date === row.date)) * 100}%`,
              top: `calc(${y(row.computedMinor) / CHART_HEIGHT} * var(--chart))`,
            }}
            className={`absolute size-2.5 -translate-1/2 rotate-45 rounded-[2px] border-2 [--chart:11rem] sm:[--chart:14rem] ${row.isMismatch ? 'border-warning bg-warning-tint' : 'border-ramp-2 bg-paper'}`}
          />
        ))}
        <Playhead share={shareOf(at)}>
          <span
            style={{ top: `calc(${y(day.balance) / CHART_HEIGHT} * var(--chart))` }}
            className="absolute left-0 size-3 -translate-1/2 rounded-full border-2 border-paper bg-accent [--chart:11rem] sm:[--chart:14rem]"
          />
        </Playhead>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted tabular-nums">
        <span>{fmt.date(days[0]!.date)}</span>
        <span className="hidden sm:inline">Point to read a day, click to go to it</span>
        <span>{fmt.date(days.at(-1)!.date)}</span>
      </div>
    </div>
  );
}

/** How one Period's drawing turns into another's. */
function useMorph() {
  return useReducedMotion() ? { duration: 0 } : { duration: 0.7, ease: EASE };
}

/** A line at a share of the width: a full-width layer moved by a transform alone. */
function Playhead({ share, children }: { share: number; children?: React.ReactNode }) {
  return (
    <motion.div
      aria-hidden
      initial={false}
      animate={{ x: `${share * 100}%` }}
      transition={{ type: 'spring', stiffness: 700, damping: 50 }}
      className="pointer-events-none absolute inset-0"
    >
      <span className="absolute inset-y-0 left-0 w-px bg-accent" />
      {children}
    </motion.div>
  );
}

interface CompactBarProps {
  days: readonly Day[];
  at: number;
  isShown: boolean;
  amount: (minor: number) => string;
}

/** The instrument once scrolled past: the balance as of the rows being read, on a small line. */
function CompactBar({ days, at, isShown, amount }: CompactBarProps) {
  const fmt = useFormatter();
  const { line } = useMemo(() => balancePaths(days, MINI_HEIGHT), [days]);
  const day = days[at]!;
  return (
    // Takes no height, so showing it never moves the rows under it.
    <div className="pointer-events-none sticky top-0 z-20 -my-3 h-0">
      <motion.div
        aria-hidden={!isShown}
        initial={false}
        animate={isShown ? { y: 0, opacity: 1 } : { y: -24, opacity: 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="-mx-4 flex h-18 items-center gap-6 border-b border-rule-strong floating-surface px-4 md:-mx-6 md:px-6"
      >
        <div className="shrink-0">
          <p className="text-xs text-muted tabular-nums">{fmt.date(day.date)}</p>
          <p className="font-display text-2xl leading-tight tracking-tight">
            <RollingAmount text={amount(day.balance)} isTracking />
          </p>
        </div>
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <svg
            viewBox={`0 0 ${W} ${MINI_HEIGHT}`}
            preserveAspectRatio="none"
            className="h-10 w-full"
          >
            <path
              d={line}
              fill="none"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              className="stroke-ramp-3"
            />
          </svg>
          <Playhead share={at / Math.max(1, days.length - 1)} />
        </div>
      </motion.div>
    </div>
  );
}

interface LedgerDaysProps {
  ledger: Ledger;
  reading: string | null;
  onPoint: (date: string | null) => void;
}

/** The Ledger as a statement of days, oldest first: down the page is forward in time. */
const LedgerDays = memo(function LedgerDays({ ledger, reading, onPoint }: LedgerDaysProps) {
  const fmt = useFormatter();
  const amount = useAmount(ledger);
  return (
    <section
      aria-label="Ledger"
      onPointerLeave={() => onPoint(null)}
      className="flex flex-col gap-10"
    >
      {ledger.months
        .filter((month) => month.rows.length > 0)
        .map((month) => (
          <section key={month.key} aria-label={fmt.period(month.key)}>
            <header className="flex flex-wrap items-baseline justify-between gap-x-6 border-b border-rule-strong pb-2">
              <h2 className="font-display text-2xl tracking-tight">
                {fmt.period(month.key)}
                {monthNote(month) && (
                  <span className="ml-2 font-sans text-sm tracking-normal text-muted [font-variation-settings:normal]">
                    {monthNote(month)}
                  </span>
                )}
              </h2>
              <p className="flex gap-x-5 text-sm text-muted tabular-nums">
                <span>In {amount(month.moneyInMinor)}</span>
                <span>Out {amount(month.moneyOutMinor)}</span>
                <span className="text-ink">{amount(month.closing.balanceMinor)}</span>
              </p>
            </header>
            {[...Map.groupBy(month.rows, (row) => row.date)].map(([date, rows]) => (
              <div
                key={date}
                data-day={date}
                onPointerEnter={() => onPoint(date)}
                className="grid scroll-mt-22 border-b border-rule sm:grid-cols-[7rem_1fr]"
              >
                <p
                  className={`pt-2.5 text-sm tabular-nums transition-colors ${date === reading ? 'font-medium text-accent-ink' : 'text-muted'}`}
                >
                  {fmt.date(date)}
                </p>
                <ul>
                  {rows.map((row, index) => (
                    <DayRow key={index} row={row} amount={amount} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
    </section>
  );
});

function DayRow({ row, amount }: { row: LedgerRow; amount: (minor: number) => string }) {
  if (row.kind === 'gap') {
    return (
      <li className="py-2.5 text-sm">
        <span className={BADGE_CLASS.warning}>Gap</span> No Import covers these days.
      </li>
    );
  }
  if (row.kind === 'statementBalance') {
    return (
      <li className="flex items-center justify-between gap-4 py-2.5 text-sm text-ink-soft">
        <span className="flex flex-wrap items-center gap-2">
          Statement balance
          <span className={row.isMismatch ? BADGE_CLASS.warning : BADGE_CLASS.neutral}>
            {row.isMismatch ? `Differs by ${amount(row.differenceMinor)}` : 'Agrees'}
          </span>
        </span>
        <span className="tabular-nums">{amount(row.balanceMinor)}</span>
      </li>
    );
  }
  const isMoney = row.kind === 'transaction';
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 rounded-md py-2.5 text-sm hover:bg-sunken sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_7rem_7rem]">
      {isMoney ? (
        <Link
          href={`/transactions/${row.id}`}
          className="truncate font-medium after:absolute after:inset-0"
        >
          {row.name || '(no description)'}
        </Link>
      ) : (
        <span>{row.kind === 'snapshot' ? 'Balance snapshot' : 'Account opened'}</span>
      )}
      <span
        className={`hidden truncate sm:block ${isMoney ? classificationKindClass(row.classification.kind) : ''}`}
      >
        {isMoney && classificationText(row.classification)}
      </span>
      <span
        className={`text-right font-medium tabular-nums ${isMoney && row.amountMinor > 0 ? 'text-positive' : ''}`}
      >
        {amount(row.amountMinor)}
      </span>
      <span className="hidden text-right text-muted tabular-nums sm:block">
        {amount(row.balanceAfterMinor)}
      </span>
    </li>
  );
}
