'use client';

/*
 * PROTOTYPE C "Dial": one Payee at a time. The list is a wheel that snaps a Payee into its reading
 * line; name, figures and curve follow it as it turns.
 */
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { Input } from '@/components/ui/input';
import { intervalName } from '@/lib/reporting/interval-scale';
import type { ListOrder } from '@/lib/spend-order';
import { logoUrl } from '@/lib/website';
import { payeeTotalText } from '../view';
import {
  matches,
  outOf,
  Recent,
  SPRING,
  STILL,
  usePicked,
  type ProtoPayee,
  type VariantProps,
} from './shared';

const ROW = 44;

export function VariantC({ payees, periodLabel }: VariantProps) {
  const isReduced = useReducedMotion();
  const [picked, pick] = usePicked();
  const [sort, setSort] = useState<ListOrder>('spend');
  const [query, setQuery] = useState('');
  const [direction, setDirection] = useState(1);

  const bySpend = [...payees].sort((a, b) => outOf(b) - outOf(a));
  const listed = (sort === 'spend' ? bySpend : payees).filter((payee) => matches(payee, query));
  const at = Math.max(
    0,
    listed.findIndex(({ id }) => id === picked),
  );
  const payee = listed[at];

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 self-start md:sticky md:top-4">
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter Payees…"
            aria-label="Filter Payees"
          />
          <div role="group" aria-label="Order Payees" className={SEGMENTED_CONTROL_CLASS}>
            {(['spend', 'name'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={sort === value}
                onClick={() => setSort(value)}
                className={sort === value ? SEGMENT_CLASS.on : SEGMENT_CLASS.off}
              >
                {value === 'spend' ? 'Largest spend' : 'A-Z'}
              </button>
            ))}
          </div>
          {payee && (
            <Wheel
              key={`${sort}-${query}`}
              payees={listed}
              at={at}
              onTurn={(next) => {
                setDirection(next > at ? 1 : -1);
                pick(listed[next]!.id);
              }}
            />
          )}
        </div>
        {payee ? (
          <Reading
            payee={payee}
            rank={bySpend.indexOf(payee) + 1}
            allOut={payees.reduce((a, p) => a + outOf(p), 0)}
            direction={direction}
            periodLabel={periodLabel}
          />
        ) : (
          <p className="text-sm text-muted">No Payee matches.</p>
        )}
      </div>
    </MotionConfig>
  );
}

interface WheelProps {
  payees: ProtoPayee[];
  at: number;
  onTurn: (index: number) => void;
}

function Wheel({ payees, at, onTurn }: WheelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: ref });
  const first = useRef(at);
  // The scroll event of the first placing isn't a turn.
  const latest = useRef(at);

  useLayoutEffect(() => {
    ref.current!.scrollTop = first.current * ROW;
  }, []);
  useEffect(() => {
    latest.current = at;
  }, [at]);

  const turnTo = (index: number) => {
    const to = Math.min(payees.length - 1, Math.max(0, index));
    ref.current!.scrollTo({ top: to * ROW, behavior: 'smooth' });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: payees.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    turnTo(to);
  };

  return (
    <div className="relative [--wheel:15rem] md:[--wheel:min(32rem,60vh)]">
      <div
        aria-hidden
        className="absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-md bg-accent-tint"
      >
        <span className="absolute inset-y-0 left-0 w-0.5 rounded-full bg-accent" />
      </div>
      <div
        ref={ref}
        role="listbox"
        aria-label="Payees"
        aria-activedescendant={`dial-${payees[at]!.id}`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onScroll={(event) => {
          const next = Math.round(event.currentTarget.scrollTop / ROW);
          if (next === latest.current || !payees[next]) return;
          latest.current = next;
          onTurn(next);
        }}
        className="relative h-[var(--wheel)] snap-y snap-mandatory overflow-y-auto overscroll-contain [mask-image:linear-gradient(transparent,black_30%,black_70%,transparent)] [perspective:700px] [scrollbar-width:none]"
      >
        <div className="py-[calc(var(--wheel)/2-22px)]">
          {payees.map((payee, i) => (
            <WheelRow
              key={payee.id}
              payee={payee}
              index={i}
              scrollY={scrollY}
              isAt={i === at}
              onPick={() => turnTo(i)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface WheelRowProps {
  payee: ProtoPayee;
  index: number;
  scrollY: MotionValue<number>;
  isAt: boolean;
  onPick: () => void;
}

function WheelRow({ payee, index, scrollY, isAt, onPick }: WheelRowProps) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  /** Rows between this one and the reading line, signed. */
  const away = useTransform(scrollY, (y) => index - y / ROW);
  const rotateX = useTransform(away, (d) => (isReduced ? 0 : Math.max(-65, Math.min(65, d * -11))));
  const x = useTransform(away, (d) => (isReduced ? 0 : Math.min(40, d * d * 1.3)));
  const scale = useTransform(away, (d) => (isReduced ? 1 : 1 - Math.min(0.25, Math.abs(d) * 0.04)));
  return (
    <motion.div
      id={`dial-${payee.id}`}
      role="option"
      aria-selected={isAt}
      onClick={onPick}
      style={{ rotateX, x, scale, height: ROW, transformOrigin: 'left center' }}
      className={`flex cursor-pointer snap-center items-center justify-between gap-3 px-4 text-sm transition-colors ${
        isAt ? 'font-medium text-ink' : 'text-muted hover:text-ink'
      }`}
    >
      <span className="truncate">{payee.name}</span>
      <span className="shrink-0 text-xs tabular-nums">{payeeTotalText(payee.totalMinor, fmt)}</span>
    </motion.div>
  );
}

interface ReadingProps {
  payee: ProtoPayee;
  rank: number;
  allOut: number;
  direction: number;
  periodLabel: string;
}

function Reading({ payee, rank, allOut, direction, periodLabel }: ReadingProps) {
  const fmt = useFormatter();
  const out = outOf(payee);
  const largest = payee.intervals.reduce((a, b) => (b.valueMinor < a.valueMinor ? b : a));
  const average = payee.count ? Math.round((payee.totalMinor ?? 0) / payee.count) : null;
  return (
    <section aria-label={`Payee ${payee.name}`} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="relative h-14 overflow-hidden md:h-[4.5rem]">
          <AnimatePresence initial={false} custom={direction}>
            <motion.h2
              key={payee.id}
              custom={direction}
              variants={{
                enter: (d: number) => ({ y: `${d * 100}%` }),
                here: { y: '0%' },
                leave: (d: number) => ({ y: `${d * -100}%` }),
              }}
              initial="enter"
              animate="here"
              exit="leave"
              className="absolute inset-0 flex items-center gap-4 font-display text-4xl tracking-tight md:text-6xl"
            >
              <Logo name={payee.name} logoUrl={logoUrl(payee.website)} />
              <span className="truncate leading-tight">{payee.name}</span>
            </motion.h2>
          </AnimatePresence>
        </div>
        <p className="font-display text-3xl tracking-tight">
          <RollingAmount text={payeeTotalText(payee.totalMinor, fmt)} />
        </p>
        <p className="text-sm text-muted">
          {payee.count} Transaction{payee.count === 1 ? '' : 's'} · {periodLabel}
        </p>
      </div>
      <Curve payee={payee} />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-rule py-4 lg:grid-cols-4">
        <Fact label="Rank by money out" text={out > 0 ? String(rank) : '—'} />
        <Fact label="Share of money out" text={out > 0 ? fmt.percent(out / allOut) : '—'} />
        <Fact label="Average per Transaction" text={payeeTotalText(average, fmt)} />
        <Fact
          label={out > 0 ? `Largest, ${intervalName(largest)}` : 'Largest Interval'}
          text={payeeTotalText(out > 0 ? largest.valueMinor : null, fmt)}
        />
      </dl>
      <Recent payee={payee} />
    </section>
  );
}

function Fact({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="text-lg">
        <RollingAmount text={text} />
      </dd>
    </div>
  );
}

/** Net by Interval, money out up; the line bends from one Payee's shape to the next. */
function Curve({ payee }: { payee: ProtoPayee }) {
  const fmt = useFormatter();
  const [pointed, setPointed] = useState<number | null>(null);
  const { intervals } = payee;
  const count = intervals.length;
  const values = intervals.map(({ valueMinor }) => -valueMinor);
  const top = Math.max(0, ...values);
  const foot = Math.min(0, ...values);
  const span = top - foot || 1;
  const x = (i: number) => (count > 1 ? (i / (count - 1)) * 100 : 50);
  const y = (value: number) => 6 + ((top - value) / span) * 88;
  const line = (from: number, to: number) =>
    values
      .slice(from, to + 1)
      .map((value, i) => `${i ? 'L' : 'M'}${x(from + i).toFixed(2)} ${y(value).toFixed(2)}`)
      .join(' ');
  const last = count - 1;
  const at = Math.min(pointed ?? last, last);
  const solidEnd = intervals[last]!.isPartial && count > 1 ? last - 1 : last;
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    vectorEffect: 'non-scaling-stroke',
    strokeLinejoin: 'round',
  } as const;

  return (
    <div
      onPointerMove={(event) => {
        const { left, width } = event.currentTarget.getBoundingClientRect();
        const next = Math.round(((event.clientX - left) / width) * last);
        setPointed(Math.min(last, Math.max(0, next)));
      }}
      onPointerLeave={() => setPointed(null)}
      className="flex flex-col gap-2"
    >
      <p className="flex justify-between text-sm text-muted">
        <span>{intervalName(intervals[at]!)}</span>
        <span className="font-medium text-ink">
          <RollingAmount text={payeeTotalText(intervals[at]!.valueMinor, fmt)} />
        </span>
      </p>
      <div className="relative h-48 text-ink-soft" key={count}>
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <motion.path
            className="fill-ink-soft/10"
            initial={false}
            animate={{ d: `${line(0, last)} L100 ${y(0).toFixed(2)} L0 ${y(0).toFixed(2)} Z` }}
          />
          <motion.line
            x1={0}
            x2={100}
            className="stroke-rule-strong"
            vectorEffect="non-scaling-stroke"
            initial={false}
            animate={{ y1: y(0), y2: y(0) }}
          />
          <motion.path {...stroke} initial={false} animate={{ d: line(0, solidEnd) }} />
          {solidEnd < last && (
            <motion.path
              {...stroke}
              strokeDasharray="3 3"
              initial={false}
              animate={{ d: line(solidEnd, last) }}
            />
          )}
        </svg>
        <motion.span
          aria-hidden
          className="absolute inset-y-0 w-px bg-accent/50"
          initial={false}
          animate={{ left: `${x(at)}%` }}
        />
        <motion.span
          aria-hidden
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper bg-accent"
          initial={false}
          animate={{ left: `${x(at)}%`, top: `${y(values[at]!)}%` }}
        />
      </div>
      <p className="flex justify-between text-xs text-muted">
        <span>{intervals[0]!.label}</span>
        <span>{intervalName(intervals[last]!)}</span>
      </p>
    </div>
  );
}
