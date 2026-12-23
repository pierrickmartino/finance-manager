'use client';

/*
 * PROTOTYPE B "Race": the ranking of Payees through time. A scrubber of the Period's Intervals is
 * the control; dragging or playing it re-ranks the rows, and a row opens in place.
 */
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import {
  CARD_CLASS,
  SEGMENT_CLASS,
  SEGMENTED_CONTROL_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import { Input } from '@/components/ui/input';
import { intervalName } from '@/lib/reporting/interval-scale';
import { logoUrl } from '@/lib/website';
import { payeeTotalText } from '../view';
import {
  matches,
  Recent,
  SPRING,
  STILL,
  usePicked,
  type ProtoPayee,
  type VariantProps,
} from './shared';

type Mode = 'running' | 'alone';
const TOP = 12;
const STEP_MS = 850;

/** The Payee's net at a step: summed since the Period's start, or that Interval's alone. */
function netAt(payee: ProtoPayee, step: number, mode: Mode): number {
  const from = mode === 'running' ? 0 : step;
  return payee.intervals.slice(from, step + 1).reduce((a, { valueMinor }) => a + valueMinor, 0);
}

function rankingAt(payees: ProtoPayee[], step: number, mode: Mode) {
  if (step < 0) return [];
  return payees
    .map((payee) => ({ payee, net: netAt(payee, step, mode) }))
    .filter(({ net }) => net < 0)
    .sort((a, b) => a.net - b.net || a.payee.name.localeCompare(b.payee.name));
}

export function VariantB({ payees }: VariantProps) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const [picked, pick] = usePicked();
  const [asked, setStep] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('running');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAll, setIsAll] = useState(false);
  const [query, setQuery] = useState('');
  const [pointedId, setPointedId] = useState<string | null>(null);

  const intervals = payees[0]?.intervals ?? [];
  const last = intervals.length - 1;
  const step = Math.min(asked ?? last, last);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => {
      if (step >= last) setIsPlaying(false);
      else setStep(step + 1);
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [isPlaying, last, step]);

  if (last < 0) return <p className="text-sm text-muted">No Payees yet.</p>;

  const ranking = rankingAt(payees, step, mode);
  const before = new Map(rankingAt(payees, step - 1, mode).map(({ payee }, i) => [payee.id, i]));
  const ranked = ranking.map((entry, rank) => ({ ...entry, rank }));
  const found = ranked.filter(({ payee }) => matches(payee, query));
  const rows = isAll || query ? found : found.slice(0, TOP);
  const max = Math.max(1, -(ranking[0]?.net ?? 0));
  const sum = ranking.reduce((a, { net }) => a + net, 0);
  const marked = payees.find(({ id }) => id === (pointedId ?? picked));

  const play = () => {
    if (!isPlaying && step >= last) setStep(0);
    setIsPlaying(!isPlaying);
  };

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="flex flex-col gap-4">
        <div className={`${CARD_CLASS} sticky top-2 z-10 flex flex-col gap-3 p-4`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="flex flex-col">
              <span className="text-sm text-muted">
                Money out{' '}
                {mode === 'running'
                  ? `from ${intervals[0]!.label} through ${intervalName(intervals[step]!)}`
                  : `in ${intervalName(intervals[step]!)}`}
              </span>
              <span className="font-display text-4xl tracking-tight">
                <RollingAmount text={payeeTotalText(sum, fmt)} />
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Rank by" className={SEGMENTED_CONTROL_CLASS}>
                {(['running', 'alone'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    onClick={() => setMode(value)}
                    className={mode === value ? SEGMENT_CLASS.on : SEGMENT_CLASS.off}
                  >
                    {value === 'running' ? 'Running total' : 'Interval alone'}
                  </button>
                ))}
              </div>
              <button type="button" onClick={play} className={`${SMALL_BUTTON_CLASS} w-16`}>
                {isPlaying ? 'Pause' : 'Play'}
              </button>
            </div>
          </div>
          <Scrubber
            payees={payees}
            marked={marked}
            step={step}
            mode={mode}
            onStep={(next) => {
              setIsPlaying(false);
              setStep(next);
            }}
          />
        </div>

        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter Payees…"
          aria-label="Filter Payees"
          className="w-56"
        />

        <ol className="relative flex flex-col">
          <AnimatePresence initial={false} mode="popLayout">
            {rows.map(({ payee, net, rank }) => {
              const was = before.get(payee.id);
              const isOpen = picked === payee.id;
              return (
                <motion.li
                  key={payee.id}
                  layout="position"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 24 }}
                  onPointerEnter={() => setPointedId(payee.id)}
                  onPointerLeave={() => setPointedId(null)}
                  className={`border-b border-rule ${isOpen ? 'bg-surface' : ''}`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => pick(isOpen ? null : payee.id)}
                    className="group grid w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-2 text-left text-sm hover:bg-sunken md:grid-cols-[2rem_13rem_minmax(0,1fr)_9rem_3rem]"
                  >
                    <span className="font-display text-xl text-muted tabular-nums">{rank + 1}</span>
                    <span className="flex min-w-0 items-center gap-2">
                      <Logo name={payee.name} logoUrl={logoUrl(payee.website)} size="sm" />
                      <span className="truncate font-medium">{payee.name}</span>
                    </span>
                    <span className="order-last col-span-3 mt-1 h-1.5 md:order-none md:col-span-1 md:mt-0 md:h-4">
                      <motion.span
                        className={`block h-full origin-left rounded-sm ${
                          isOpen ? 'bg-accent' : 'bg-ink-soft group-hover:bg-accent'
                        }`}
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(0.3, (-net / max) * 100)}%` }}
                      />
                    </span>
                    <span className="text-right">
                      <RollingAmount text={payeeTotalText(net, fmt)} />
                    </span>
                    <Moved by={was === undefined ? null : was - rank} isFirst={step === 0} />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="py-3 md:pl-9">
                          <Recent payee={payee} limit={5} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
        {rows.length === 0 && <p className="text-sm text-muted">No money out to rank.</p>}
        {!query && ranking.length > TOP && (
          <button
            type="button"
            onClick={() => setIsAll(!isAll)}
            className={`${SMALL_BUTTON_CLASS} self-start`}
          >
            {isAll ? `Top ${TOP} only` : `All ${ranking.length} Payees with money out`}
          </button>
        )}
      </div>
    </MotionConfig>
  );
}

/** Places won or lost since the Interval before. */
function Moved({ by, isFirst }: { by: number | null; isFirst: boolean }) {
  const text = isFirst || by === 0 ? '' : by === null ? 'new' : by > 0 ? `▲ ${by}` : `▼ ${-by}`;
  return (
    <span className="hidden text-right text-xs text-muted tabular-nums md:block">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={text}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

interface ScrubberProps {
  payees: ProtoPayee[];
  /** The pointed or open Payee, its part of each Interval picked out. */
  marked: ProtoPayee | undefined;
  step: number;
  mode: Mode;
  onStep: (step: number) => void;
}

function Scrubber({ payees, marked, step, mode, onStep }: ScrubberProps) {
  const track = useRef<HTMLDivElement>(null);
  const intervals = payees[0]!.intervals;
  const count = intervals.length;
  const outAt = (payee: ProtoPayee, i: number) => Math.max(0, -payee.intervals[i]!.valueMinor);
  const outs = intervals.map((_, i) => payees.reduce((a, payee) => a + outAt(payee, i), 0));
  const max = Math.max(1, ...outs);

  const toPointer = (event: PointerEvent) => {
    const { left, width } = track.current!.getBoundingClientRect();
    const at = Math.floor(((event.clientX - left) / width) * count);
    const next = Math.min(count - 1, Math.max(0, at));
    if (next !== step) onStep(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const to = { ArrowLeft: step - 1, ArrowRight: step + 1, Home: 0, End: count - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    onStep(Math.min(count - 1, Math.max(0, to)));
  };

  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label="Interval"
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={step + 1}
      aria-valuetext={intervalName(intervals[step]!)}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        toPointer(event);
      }}
      onPointerMove={(event) => event.buttons === 1 && toPointer(event)}
      className="relative cursor-ew-resize touch-none select-none"
    >
      <div className="flex h-20 items-end">
        {intervals.map((interval, i) => {
          const isIn = mode === 'running' ? i <= step : i === step;
          return (
            <span key={interval.key} className="relative flex h-full flex-1 items-end px-px">
              <motion.span
                className={`relative block w-full overflow-hidden rounded-t-sm transition-colors ${isIn ? 'bg-ink-soft' : 'bg-rule'}`}
                initial={{ height: 0 }}
                animate={{ height: `${(outs[i]! / max) * 100}%` }}
              >
                <motion.span
                  className="absolute inset-x-0 bottom-0 block bg-accent"
                  initial={false}
                  animate={{
                    height: marked && outs[i] ? `${(outAt(marked, i) / outs[i]!) * 100}%` : '0%',
                  }}
                />
              </motion.span>
            </span>
          );
        })}
      </div>
      <motion.span
        aria-hidden
        className="absolute -top-1 bottom-4 w-0.5 rounded-full bg-accent"
        initial={false}
        animate={{ left: `${((step + 1) / count) * 100}%` }}
      >
        <span className="absolute -top-1 left-1/2 size-3 -translate-x-1/2 rounded-full border-2 border-surface bg-accent" />
      </motion.span>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{intervals[0]!.label}</span>
        <span>{intervalName(intervals[count - 1]!)}</span>
      </div>
    </div>
  );
}
