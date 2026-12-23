'use client';

/*
 * PROTOTYPE A "Map": the Period's money out as a zoomable treemap. Area is the Payee total, the
 * bars inside are its Intervals. A tile grows into its own detail; the small ones are one tile that
 * zooms into the next map.
 */
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import { GHOST_BUTTON_CLASS } from '@/components/surface';
import { Input } from '@/components/ui/input';
import { intervalName } from '@/lib/reporting/interval-scale';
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
import { squarify, type Rect } from './treemap';

const GAP = 4;
/** A Payee under this share of the map joins the "smaller" tile. */
const SMALLEST_SHARE = 0.009;
const MIN_TILES = 6;
const NARROW = 640;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** The maps, each the next one's "smaller Payees". */
function levelsOf(spenders: ProtoPayee[]): ProtoPayee[][] {
  const levels: ProtoPayee[][] = [];
  let rest = spenders;
  while (rest.length > 0) {
    const sum = rest.reduce((a, payee) => a + outOf(payee), 0);
    const small = rest.findIndex((p, i) => i >= MIN_TILES && outOf(p) / sum < SMALLEST_SHARE);
    const cut = small === -1 || rest.length - small < 3 ? rest.length : small;
    levels.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return levels;
}

export function VariantA({ payees, periodLabel }: VariantProps) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const [ref, width] = useWidth();
  const [picked, pick] = usePicked();
  const [query, setQuery] = useState('');
  const [asked, setLevel] = useState(0);
  const [direction, setDirection] = useState(1);
  const [pointedId, setPointedId] = useState<string | null>(null);

  const shown = payees.filter((payee) => matches(payee, query));
  const spenders = shown.filter((p) => outOf(p) > 0).sort((a, b) => outOf(b) - outOf(a));
  const others = shown.filter((p) => outOf(p) === 0 && p.totalMinor !== null);
  const quiet = shown.filter((p) => p.totalMinor === null);
  const levels = levelsOf(spenders);
  const level = Math.min(asked, Math.max(0, levels.length - 1));
  const tiles = levels[level] ?? [];
  const smaller = levels.slice(level + 1).flat();
  const smallerOut = smaller.reduce((a, p) => a + outOf(p), 0);
  const allOut = payees.reduce((a, p) => a + outOf(p), 0);

  const height = width < NARROW ? 620 : 580;
  const rects = squarify(
    [...tiles.map(outOf), ...(smaller.length ? [smallerOut] : [])],
    width,
    height,
  );
  const open = payees.find((p) => p.id === picked) ?? null;
  const pointed = payees.find((p) => p.id === pointedId) ?? null;
  const goTo = (next: number) => {
    setDirection(next > level ? 1 : -1);
    setLevel(next);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && pick(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // An open Payee with no tile on this map (money in, quiet, or on another map) rises from its foot.
  const extra = open && !tiles.includes(open) ? [open] : [];
  const readout = pointed ?? open;

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="flex min-w-0 flex-col">
            <span className="truncate text-sm text-muted">
              {readout ? readout.name : 'Money out'} · {periodLabel}
              {readout && outOf(readout) > 0 && ` · ${fmt.percent(outOf(readout) / allOut)}`}
            </span>
            <span className="font-display text-4xl tracking-tight">
              <RollingAmount text={payeeTotalText(readout ? readout.totalMinor : -allOut, fmt)} />
            </span>
          </p>
          <div className="flex items-center gap-2">
            {level > 0 && !open && (
              <button type="button" className={GHOST_BUTTON_CLASS} onClick={() => goTo(level - 1)}>
                ← Larger Payees
              </button>
            )}
            <Input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setLevel(0);
              }}
              placeholder="Filter Payees…"
              aria-label="Filter Payees"
              className="w-56"
            />
          </div>
        </div>

        <motion.div
          ref={ref}
          className="relative overflow-hidden"
          initial={false}
          animate={{ height: open && width < NARROW ? 780 : height }}
        >
          <AnimatePresence initial={false} custom={direction}>
            {width > 0 && (
              <motion.div
                key={level}
                custom={direction}
                className="absolute inset-0"
                style={{ transformOrigin: '100% 100%' }}
                variants={{
                  enter: (d: number) => ({ opacity: 0, scale: d > 0 ? 0.25 : 2.2 }),
                  here: { opacity: 1, scale: 1 },
                  leave: (d: number) => ({ opacity: 0, scale: d > 0 ? 2.2 : 0.25 }),
                }}
                initial="enter"
                animate="here"
                exit="leave"
              >
                <AnimatePresence>
                  {[...tiles, ...extra].map((payee, i) => (
                    <Tile
                      key={payee.id}
                      payee={payee}
                      rect={
                        i < tiles.length ? rects[i]! : { x: width / 2 - 40, y: height, w: 80, h: 8 }
                      }
                      full={{ w: width, h: width < NARROW ? 780 : height }}
                      isOpen={open === payee}
                      isHidden={open !== null && open !== payee}
                      order={i}
                      onOpen={() => pick(payee.id)}
                      onClose={() => pick(null)}
                      onPoint={setPointedId}
                    />
                  ))}
                </AnimatePresence>
                {smaller.length > 0 && (
                  <motion.button
                    type="button"
                    onClick={() => goTo(level + 1)}
                    initial={false}
                    animate={{ ...box(rects.at(-1)!), opacity: open ? 0 : 1 }}
                    whileTap={{ scale: 0.98 }}
                    className="absolute flex flex-col items-start justify-between overflow-hidden rounded-md border border-dashed border-rule-strong p-2 text-left text-sm hover:border-accent hover:bg-sunken"
                  >
                    <span className="font-medium">{smaller.length} smaller Payees</span>
                    <span className="text-xs text-muted tabular-nums">
                      {payeeTotalText(-smallerOut, fmt)} · zoom in
                    </span>
                  </motion.button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          {spenders.length === 0 && !open && (
            <p className="text-sm text-muted">No money out to draw.</p>
          )}
        </motion.div>

        <Strip label="Money in" payees={others} onOpen={pick} />
        <Strip label="Nothing in the Period" payees={quiet} onOpen={pick} />
      </div>
    </MotionConfig>
  );
}

const box = ({ x, y, w, h }: Rect) => ({
  left: x + GAP / 2,
  top: y + GAP / 2,
  width: Math.max(0, w - GAP),
  height: Math.max(0, h - GAP),
});

interface TileProps {
  payee: ProtoPayee;
  rect: Rect;
  full: { w: number; h: number };
  isOpen: boolean;
  isHidden: boolean;
  order: number;
  onOpen: () => void;
  onClose: () => void;
  onPoint: (id: string | null) => void;
}

function Tile(props: TileProps) {
  const { payee, rect, full, isOpen, isHidden, order, onOpen, onClose, onPoint } = props;
  const fmt = useFormatter();
  const isNarrow = full.w < NARROW;
  const hasName = rect.w > 36 && rect.h > 28;
  const hasAmount = rect.w > 96 && rect.h > 52;
  const hasBars = rect.w > 70 && rect.h > 84;
  const target = isOpen ? box({ x: 0, y: 0, ...full }) : box(rect);
  // The tile's own bars become the detail's chart.
  const bars = isOpen
    ? {
        left: 24,
        bottom: isNarrow ? 400 : 48,
        width: isNarrow ? full.w - 56 : full.w * 0.52 - 48,
        height: isNarrow ? 170 : full.h * 0.5,
      }
    : { left: 8, bottom: 0, width: Math.max(0, rect.w - 20), height: Math.max(0, rect.h * 0.42) };
  const values = payee.intervals.map((interval) => -interval.valueMinor);
  const max = Math.max(1, ...values.map(Math.abs));

  return (
    <motion.div
      initial={{ ...box(rect), opacity: 0, scale: 0.92 }}
      animate={{ ...target, opacity: isHidden ? 0 : 1, scale: isHidden ? 0.96 : 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ ...SPRING, opacity: { duration: 0.18, delay: isOpen ? 0 : order * 0.008 } }}
      style={{ zIndex: isOpen ? 2 : 1, pointerEvents: isHidden ? 'none' : undefined }}
      className={`group absolute overflow-hidden rounded-md border bg-surface ${
        isOpen ? 'border-rule-strong' : 'border-rule hover:border-accent hover:bg-sunken'
      }`}
      onPointerEnter={() => onPoint(payee.id)}
      onPointerLeave={() => onPoint(null)}
    >
      <motion.div
        aria-hidden={!isOpen}
        className="absolute flex items-end gap-px"
        initial={false}
        animate={{ ...bars, opacity: isOpen || hasBars ? 1 : 0 }}
      >
        {payee.intervals.map((interval, i) => (
          <motion.span
            key={interval.key}
            title={
              isOpen
                ? `${intervalName(interval)}: ${payeeTotalText(interval.valueMinor, fmt)}`
                : undefined
            }
            className={`min-w-0 flex-1 rounded-t-[2px] ${
              isOpen
                ? `${interval.isPartial ? 'border border-b-0 border-dashed border-ink-soft' : 'bg-ink-soft'} hover:bg-accent`
                : 'bg-rule-strong/70 group-hover:bg-faint'
            }`}
            initial={{ height: 0 }}
            animate={{ height: `${(Math.abs(values[i]!) / max) * 100}%` }}
            transition={{ ...SPRING, delay: i * 0.012 }}
          />
        ))}
      </motion.div>

      {isOpen ? (
        <TileDetail payee={payee} isNarrow={isNarrow} onClose={onClose} />
      ) : (
        <button
          type="button"
          onClick={onOpen}
          onFocus={() => onPoint(payee.id)}
          tabIndex={isHidden ? -1 : 0}
          aria-label={`${payee.name}, ${payeeTotalText(payee.totalMinor, fmt)}`}
          className="absolute inset-0 flex flex-col items-start justify-start p-2 text-left"
        >
          {hasName && (
            <span className="w-full truncate text-sm leading-tight font-medium">{payee.name}</span>
          )}
          {hasAmount && (
            <span
              className={`tabular-nums ${rect.w > 200 && rect.h > 120 ? 'font-display text-2xl tracking-tight' : 'text-xs text-muted'}`}
            >
              {payeeTotalText(payee.totalMinor, fmt)}
            </span>
          )}
        </button>
      )}
    </motion.div>
  );
}

function TileDetail({
  payee,
  isNarrow,
  onClose,
}: {
  payee: ProtoPayee;
  isNarrow: boolean;
  onClose: () => void;
}) {
  const fmt = useFormatter();
  const first = payee.intervals[0];
  const last = payee.intervals.at(-1);
  return (
    <motion.section
      aria-label={`Payee ${payee.name}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.12 }}
      className="pointer-events-none absolute inset-0"
    >
      <div className="absolute top-5 right-5 left-6 flex items-center gap-3">
        <Logo name={payee.name} logoUrl={logoUrl(payee.website)} />
        <h2 className="min-w-0 flex-1 truncate font-display text-3xl tracking-tight">
          {payee.name}
        </h2>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className={`pointer-events-auto ${GHOST_BUTTON_CLASS}`}
        >
          Back to the map
        </button>
      </div>
      <p className="absolute top-20 left-6 text-sm text-muted">
        <span className="font-medium text-ink tabular-nums">
          {payeeTotalText(payee.totalMinor, fmt)}
        </span>{' '}
        · {payee.count} Transaction{payee.count === 1 ? '' : 's'}
      </p>
      {first && last && (
        <p
          className="absolute left-6 flex justify-between text-xs text-muted"
          style={isNarrow ? { right: 24, bottom: 376 } : { width: 'calc(52% - 48px)', bottom: 22 }}
        >
          <span>{intervalName(first)}</span>
          <span>{intervalName(last)}</span>
        </p>
      )}
      <div
        className="pointer-events-auto absolute overflow-y-auto"
        style={
          isNarrow
            ? { left: 8, right: 8, bottom: 12, height: 350 }
            : { left: '53%', right: 12, top: 84, bottom: 16 }
        }
      >
        <Recent payee={payee} limit={isNarrow ? 4 : 6} />
      </div>
    </motion.section>
  );
}

function Strip({
  label,
  payees,
  onOpen,
}: {
  label: string;
  payees: ProtoPayee[];
  onOpen: (id: string) => void;
}) {
  const fmt = useFormatter();
  if (payees.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <h2 className="text-xs font-medium text-muted">{label}</h2>
      {payees.map((payee) => (
        <motion.button
          key={payee.id}
          layout="position"
          type="button"
          onClick={() => onOpen(payee.id)}
          className="rounded-md border border-rule px-2 py-1 hover:border-accent hover:bg-sunken"
        >
          {payee.name}
          {payee.totalMinor !== null && (
            <span className="ml-2 text-muted tabular-nums">
              {payeeTotalText(payee.totalMinor, fmt)}
            </span>
          )}
        </motion.button>
      ))}
    </div>
  );
}
