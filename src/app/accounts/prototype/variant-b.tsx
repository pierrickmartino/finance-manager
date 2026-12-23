'use client';
/** PROTOTYPE: throwaway, see README.md. Variant B, organised by proportion. */

import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS, HEADLINE_AMOUNT_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { HEAD, NET, sceneOf, type PartBlock, type Rect } from './blocks';
import { Change, Spark, SPRING, STILL } from './parts';
import { isLeftOut, last, sumAt, type Line, type Part, type PrototypeData } from './types';

const PART_NAMES: Record<Part, string> = {
  liquid: 'Liquid assets',
  locked: 'Locked',
  realEstate: 'Real Estate',
  loans: 'Loans',
  cards: 'Cards and overdrafts',
};
const PART_ORDER: Part[] = ['realEstate', 'liquid', 'locked', 'loans', 'cards'];
const isOwed = (part: Part) => part === 'loans' || part === 'cards';

const SIDE_FILL = {
  owned: 'color-mix(in oklab, var(--color-ramp-5) 70%, var(--color-surface))',
  owed: 'color-mix(in oklab, var(--color-ramp-below) 38%, var(--color-surface))',
};
const YEAR_BACK = 12;

export function VariantB({ data }: { data: PrototypeData }) {
  const isReduced = useReducedMotion();
  const fmt = useFormatter();
  const end = last(data);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [open, setOpen] = useState<Part | null>(null);
  const [openLine, setOpenLine] = useState<string | null>(null);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  const parts: PartBlock[] = PART_ORDER.flatMap((part) => {
    const lines = data.lines.filter((line) => line.part === part);
    const total = Math.abs(sumAt(lines, end));
    return total > 0 ? [{ part, side: isOwed(part) ? 'owed' : 'owned', size: total, lines }] : [];
  });
  const net = sumAt(data.lines, end);
  const leftOut = data.lines.filter((line) => isLeftOut(line, end));
  const line = data.lines.find((item) => item.id === openLine);

  const zoomTo = (part: Part | null, lineId: string | null = null) => {
    setOpen(part);
    setOpenLine(lineId);
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (openLine) setOpenLine(null);
      else setOpen(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openLine]);

  const places = size && sceneOf({ parts, net, open, openLine, size, indexAt: end });
  const crumb = 'touch-target rounded-md px-1 hover:bg-sunken';
  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-sm">
          <nav aria-label="Depth" className="-ml-1 flex flex-wrap items-center gap-1 text-ink-soft">
            <button type="button" onClick={() => zoomTo(null)} className={crumb}>
              Balance sheet
            </button>
            {open && (
              <>
                <span className="text-muted">›</span>
                <button type="button" onClick={() => zoomTo(open)} className={crumb}>
                  {PART_NAMES[open]}
                </button>
              </>
            )}
            {line && (
              <>
                <span className="text-muted">›</span>
                <span className="px-1 text-ink">{line.name}</span>
              </>
            )}
          </nav>
          <p className="text-xs text-muted">
            {open
              ? 'Esc steps back out.'
              : `Owned on the left; owed, and what is left, on the right. ${fmt.date(data.dates[end]!)}, in CHF.`}
          </p>
        </div>

        <div
          ref={stage}
          className="relative h-[36rem] overflow-hidden sm:h-[max(32rem,calc(100dvh-14rem))]"
        >
          {/* Keyed by its size: a resize places the blocks afresh, only a zoom moves them. */}
          {places && (
            <div key={`${size.w}x${size.h}`}>
              <NetBlock
                rect={places.get(NET)!}
                label={data.label}
                net={net}
                isRail={open !== null}
              />
              {parts.map((part) => (
                <PartFrame
                  key={part.part}
                  part={part}
                  rect={places.get(part.part)!}
                  isOpen={open === part.part}
                  end={end}
                  onOpen={() => zoomTo(part.part)}
                />
              ))}
              {parts.flatMap((part) =>
                part.lines.map((item) => (
                  <LineBlock
                    key={item.id}
                    line={item}
                    side={part.side}
                    rect={places.get(item.id)!}
                    isLive={open === part.part}
                    isOpen={openLine === item.id}
                    dates={data.dates}
                    onOpen={() => zoomTo(part.part, item.id)}
                  />
                )),
              )}
            </div>
          )}
        </div>
        <p className="text-xs text-muted">
          Blocks are sized by their CHF value; the smallest are drawn large enough to find.
          {leftOut.length > 0 && (
            <span className="text-warning">
              {' '}
              Left out, no FX rate: {leftOut.map((item) => item.name).join(', ')}.
            </span>
          )}
        </p>
      </section>
    </MotionConfig>
  );
}

const placeOf = ({ x, y, w, h }: Rect) => ({ left: x, top: y, width: w, height: h });

function NetBlock({
  rect,
  label,
  net,
  isRail,
}: {
  rect: Rect;
  label: string;
  net: number;
  isRail: boolean;
}) {
  const fmt = useFormatter();
  return (
    <motion.div
      initial={false}
      animate={placeOf(rect)}
      className="absolute flex flex-col justify-end overflow-hidden rounded-xl border border-rule-strong px-2 py-1.5 sm:px-3 sm:py-2"
    >
      <p className="truncate text-xs text-ink-soft sm:text-sm">{label}</p>
      <p
        className={`truncate ${isRail || rect.h < 90 ? 'text-xs font-medium tabular-nums sm:text-sm' : `${HEADLINE_AMOUNT_CLASS} lg:text-5xl`}`}
      >
        {fmt.amount(net, { currency: 'CHF' })}
      </p>
    </motion.div>
  );
}

function PartFrame({
  part,
  rect,
  isOpen,
  end,
  onOpen,
}: {
  part: PartBlock;
  rect: Rect;
  isOpen: boolean;
  end: number;
  onOpen: () => void;
}) {
  const fmt = useFormatter();
  const total = sumAt(part.lines, end);
  const isTight = rect.w < 240;
  return (
    <motion.div
      initial={false}
      animate={placeOf(rect)}
      className={`absolute overflow-hidden rounded-xl border bg-surface transition-colors ${isOpen ? 'border-rule' : 'border-rule hover:border-ink-soft'}`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-expanded={isOpen}
        className={`absolute inset-0 flex justify-between gap-x-3 text-left -outline-offset-2 ${isTight ? 'flex-col justify-center px-2 text-xs sm:px-3 sm:text-sm' : 'px-3 text-sm'}`}
      >
        <span className={`truncate font-semibold ${isTight ? '' : 'leading-10'}`}>
          {PART_NAMES[part.part]}
        </span>
        <span
          className={`truncate text-ink-soft tabular-nums ${isTight ? '' : 'shrink-0 leading-10'}`}
          style={{ maxHeight: HEAD }}
        >
          {fmt.amount(total, { currency: 'CHF' })}
        </span>
      </button>
    </motion.div>
  );
}

function LineBlock({
  line,
  side,
  rect,
  isLive,
  isOpen,
  dates,
  onOpen,
}: {
  line: Line;
  side: 'owned' | 'owed';
  rect: Rect;
  /** Its part is open: the block itself can be opened. Before that, a click opens the part. */
  isLive: boolean;
  isOpen: boolean;
  dates: string[];
  onOpen: () => void;
}) {
  const fmt = useFormatter();
  const amount = fmt.amount(line.native.at(-1) ?? 0, { currency: line.currency });
  const hasName = rect.w > 64 && rect.h > 28;
  const hasAmount = rect.w > 110 && rect.h > 52;
  return (
    <motion.div
      initial={false}
      animate={{ ...placeOf(rect), opacity: rect.w > 0 ? 1 : 0 }}
      style={{ backgroundColor: SIDE_FILL[side] }}
      className={`absolute overflow-hidden rounded-md ${isLive ? '' : 'pointer-events-none'}`}
    >
      {isLive && !isOpen && (
        <button
          type="button"
          onClick={onOpen}
          title={`${line.name}, ${amount}`}
          aria-label={`${line.name}, ${amount}`}
          className="absolute inset-0 rounded-md -outline-offset-2 transition-colors hover:bg-ink/10"
        />
      )}
      <AnimatePresence initial={false} mode="popLayout">
        {isOpen ? (
          <motion.div
            key="detail"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.12 } }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            className="absolute inset-0"
          >
            <LineDetail line={line} dates={dates} />
          </motion.div>
        ) : (
          hasName && (
            <motion.div
              key="label"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              className="pointer-events-none absolute inset-x-0 top-0 px-2 py-1 text-sm"
            >
              <p className="truncate font-medium">{line.name}</p>
              {hasAmount && <p className="truncate text-ink-soft tabular-nums">{amount}</p>}
            </motion.div>
          )
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function LineDetail({ line, dates }: { line: Line; dates: string[] }) {
  const fmt = useFormatter();
  const end = dates.length - 1;
  const now = line.native[end] ?? 0;
  const facts = [
    ['Held at', line.group],
    ['Kind', line.kind],
    ['Currency', line.currency],
    ['IBAN', line.iban ?? '—'],
  ];
  const since = [end - 1, end - 3, end - YEAR_BACK].filter((index) => index >= 0);
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            {line.name}
            {line.hasMismatch && <span className={BADGE_CLASS.warning}>Mismatch</span>}
          </h2>
          <p className={HEADLINE_AMOUNT_CLASS}>{fmt.amount(now, { currency: line.currency })}</p>
          {line.currency !== 'CHF' && line.chf[end] != null && (
            <p className="text-sm text-ink-soft tabular-nums">
              {fmt.amount(line.chf[end], { currency: 'CHF' })}
            </p>
          )}
        </div>
        <Link href={line.href} className={SECONDARY_BUTTON_CLASS}>
          Open →
        </Link>
      </div>
      <div className="relative min-h-24 flex-1">
        <Spark values={line.native} isFilled className="absolute inset-0 size-full text-ink" />
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 rounded-md bg-surface px-3 py-2 text-sm">
        {since.map((index) => {
          const then = line.native[index] ?? null;
          return (
            <div key={index}>
              <dt className="text-xs text-muted">Since {fmt.date(dates[index]!)}</dt>
              <dd>
                <Change minor={then === null ? null : now - then} />
              </dd>
            </div>
          );
        })}
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
