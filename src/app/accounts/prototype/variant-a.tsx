'use client';
/** PROTOTYPE: throwaway, see README.md. Variant A, organised by time. */

import { animate, motion, MotionConfig, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CHART_PALETTE } from '@/components/chart-palette';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import { BADGE_CLASS, HEADLINE_AMOUNT_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { Change, SPRING, STILL } from './parts';
import { groupLines, isLeftOut, last, sumAt, type Line, type PrototypeData } from './types';

const VIEW = 100;
const REPLAY_SECONDS = 5;
const MONTHS_BACK = 12;

type Handle = 'from' | 'to';
type Group = { key: string; lines: Line[]; color: string };

/** Each group's band per date: owned stacked up from zero, owed stacked down from it. */
function bandsOf(groups: readonly Group[], count: number) {
  const up = Array<number>(count).fill(0);
  const down = Array<number>(count).fill(0);
  const net = Array<number>(count).fill(0);
  const bands = groups.flatMap((group) =>
    (['up', 'down'] as const).map((side) => {
      const edge = side === 'up' ? up : down;
      const base = [...edge];
      for (let i = 0; i < count; i += 1) {
        const part = group.lines
          .map((line) => line.chf[i] ?? 0)
          .filter((minor) => (side === 'up' ? minor > 0 : minor < 0))
          .reduce((sum, minor) => sum + minor, 0);
        edge[i]! += part;
        net[i]! += part;
      }
      return { key: `${group.key}-${side}`, group, side, base, top: [...edge] };
    }),
  );
  return { bands, net, high: Math.max(...up, 0), low: Math.min(...down, 0) };
}

export function VariantA({ data }: { data: PrototypeData }) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const end = last(data);
  const [to, setTo] = useState(end);
  const [from, setFrom] = useState(Math.max(0, end - MONTHS_BACK));
  const [solo, setSolo] = useState<string | null>(null);
  const replay = useRef<{ stop: () => void } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  useEffect(() => () => replay.current?.stop(), []);

  const groups: Group[] = groupLines(data.lines, (line) => line.group).map((group, i) => ({
    ...group,
    color: CHART_PALETTE.series[i % CHART_PALETTE.series.length]!,
  }));
  const shown = solo ? groups.filter((group) => group.key === solo) : groups;
  const lines = shown.flatMap((group) => group.lines);
  const total = sumAt(lines, to);
  const isPartial = lines.some((line) => isLeftOut(line, to));

  const stop = () => {
    replay.current?.stop();
    setIsPlaying(false);
  };
  const move = (handle: Handle, index: number) => {
    stop();
    const at = Math.min(end, Math.max(0, index));
    // The handles never cross: the comparison always runs forwards.
    if (handle === 'to') setTo(Math.max(at, from + 1));
    else setFrom(Math.min(at, to - 1));
  };
  const play = () => {
    if (isPlaying) return stop();
    setIsPlaying(true);
    replay.current = animate(from, end, {
      duration: (REPLAY_SECONDS * (end - from)) / end + 1,
      ease: 'linear',
      onUpdate: (value) => setTo(Math.max(from + 1, Math.round(value))),
      onComplete: () => setIsPlaying(false),
    });
  };

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <div>
            <p className="text-sm">
              <span className="text-ink-soft">{solo ?? data.label}</span>{' '}
              <span className="text-muted">
                {to === end ? 'at the latest date, ' : 'on '}
                {fmt.date(data.dates[to]!)}
              </span>
            </p>
            <p className={`${HEADLINE_AMOUNT_CLASS} sm:text-5xl`}>
              <RollingAmount text={fmt.amount(total, { currency: 'CHF' })} />
              {isPartial && <span className="text-base text-muted"> (partial)</span>}
            </p>
            <p className="text-sm">
              <Change isRolling minor={total - sumAt(lines, from)} currency="CHF" />{' '}
              <span className="text-muted">since {fmt.date(data.dates[from]!)}</span>
            </p>
          </div>
          <div className="flex gap-2">
            {solo && (
              <button
                type="button"
                onClick={() => setSolo(null)}
                className={SECONDARY_BUTTON_CLASS}
              >
                Show everything
              </button>
            )}
            {to !== end && !isPlaying && (
              <button
                type="button"
                onClick={() => move('to', end)}
                className={SECONDARY_BUTTON_CLASS}
              >
                Back to latest
              </button>
            )}
            <button
              type="button"
              onClick={play}
              className={`motion-reduce:hidden ${SECONDARY_BUTTON_CLASS}`}
            >
              {isPlaying ? 'Stop' : 'Replay the stretch'}
            </button>
          </div>
        </div>

        <Timeline data={data} groups={groups} solo={solo} from={from} to={to} onMove={move} />

        <div className="gap-x-10 md:columns-2 xl:columns-3">
          {groups.map((group) => (
            <BankLines
              key={group.key}
              group={group}
              from={from}
              to={to}
              isQuiet={solo !== null && solo !== group.key}
              isSolo={solo === group.key}
              onSolo={() => setSolo(solo === group.key ? null : group.key)}
            />
          ))}
        </div>
      </section>
    </MotionConfig>
  );
}

function BankLines({
  group,
  from,
  to,
  isQuiet,
  isSolo,
  onSolo,
}: {
  group: Group;
  from: number;
  to: number;
  isQuiet: boolean;
  isSolo: boolean;
  onSolo: () => void;
}) {
  const fmt = useFormatter();
  return (
    <section
      className={`mb-6 break-inside-avoid transition-opacity ${isQuiet ? 'opacity-50' : ''}`}
    >
      <button
        type="button"
        aria-pressed={isSolo}
        title={isSolo ? 'Show everything' : `Show ${group.key} alone on the chart`}
        onClick={onSolo}
        className="flex w-full items-center gap-2 border-b border-rule py-2 text-left hover:border-rule-strong"
      >
        <span className="h-6 w-1 rounded-full" style={{ background: group.color }} />
        <Logo name={group.key} logoUrl={group.lines[0]!.logoUrl} size="sm" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{group.key}</h2>
        <span className="text-sm text-ink-soft">
          <RollingAmount text={fmt.amount(sumAt(group.lines, to), { currency: 'CHF' })} />
        </span>
      </button>
      <ul>
        {group.lines.map((line) => {
          const now = line.native[to] ?? null;
          const then = line.native[from] ?? null;
          return (
            <li key={line.id}>
              <Link
                href={line.href}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-md px-2 py-1.5 text-sm hover:bg-sunken"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate" title={line.name}>
                    {line.name}
                  </span>
                  {line.hasMismatch && <span className={BADGE_CLASS.warning}>Mismatch</span>}
                </span>
                <span className="text-right">
                  {now === null ? (
                    <span className="text-muted">Not open yet</span>
                  ) : (
                    <RollingAmount text={fmt.amount(now, { currency: line.currency })} />
                  )}
                </span>
                <span className="text-xs text-muted">{line.kind}</span>
                <Change
                  isRolling
                  minor={now === null || then === null ? null : now - then}
                  className="text-right text-xs"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface TimelineProps {
  data: PrototypeData;
  groups: readonly Group[];
  solo: string | null;
  from: number;
  to: number;
  onMove: (handle: Handle, index: number) => void;
}

function Timeline({ data, groups, solo, from, to, onMove }: TimelineProps) {
  const fmt = useFormatter();
  const plot = useRef<HTMLDivElement>(null);
  const dragged = useRef<Handle | null>(null);
  const end = last(data);
  // A group left out keeps its bands at no height, so they fold away instead of vanishing.
  const { bands, net, high, low } = bandsOf(
    groups.map((group) => (solo && solo !== group.key ? { ...group, lines: [] } : group)),
    data.dates.length,
  );
  const x = (i: number) => (i / end) * VIEW;
  const y = (minor: number) => 4 + ((high - minor) / (high - low || 1)) * (VIEW - 8);
  const spot = (i: number, minor: number) => `${x(i).toFixed(2)},${y(minor).toFixed(2)}`;
  const areaOf = (base: number[], top: number[]) =>
    `M${top.map((minor, i) => spot(i, minor)).join('L')}L${base
      .map((minor, i) => spot(i, minor))
      .reverse()
      .join('L')}Z`;

  const indexAt = (event: ReactPointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    return Math.round(((event.clientX - box.left) / box.width) * end);
  };
  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const index = indexAt(event);
    // The nearer handle follows; past either of them, that one does.
    dragged.current = Math.abs(index - from) < Math.abs(index - to) ? 'from' : 'to';
    plot.current!.setPointerCapture(event.pointerId);
    onMove(dragged.current, index);
  };
  const years = data.dates.flatMap((date, i) => (date.endsWith('-12-31') ? [{ date, i }] : []));

  return (
    <div className="select-none">
      <div
        ref={plot}
        onPointerDown={onPointerDown}
        onPointerMove={(event) => dragged.current && onMove(dragged.current, indexAt(event))}
        onPointerUp={() => (dragged.current = null)}
        onPointerCancel={() => (dragged.current = null)}
        className="relative h-72 cursor-ew-resize touch-pan-y border-y border-rule"
      >
        <svg
          aria-hidden
          viewBox={`0 0 ${VIEW} ${VIEW}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
        >
          {years.map(({ date, i }) => (
            <line
              key={date}
              x1={x(i)}
              x2={x(i)}
              y1={0}
              y2={VIEW}
              vectorEffect="non-scaling-stroke"
              className="stroke-rule"
            />
          ))}
          {bands.map(({ key, group, side, base, top }) => (
            <motion.path
              key={key}
              initial={false}
              animate={{ d: areaOf(base, top) }}
              fill={group.color}
              fillOpacity={side === 'up' ? 0.5 : 0.22}
            />
          ))}
          <motion.line
            x1={0}
            x2={VIEW}
            initial={false}
            animate={{ y1: y(0), y2: y(0) }}
            vectorEffect="non-scaling-stroke"
            className="stroke-rule-strong"
          />
          <motion.path
            initial={false}
            animate={{ d: `M${net.map((minor, i) => spot(i, minor)).join('L')}` }}
            fill="none"
            vectorEffect="non-scaling-stroke"
            className="stroke-ink stroke-2"
          />
        </svg>
        {/* What lies outside the stretch steps back. */}
        <motion.div
          initial={false}
          animate={{ width: `${x(from)}%` }}
          className="pointer-events-none absolute inset-y-0 left-0 bg-paper/65"
        />
        <motion.div
          initial={false}
          animate={{ width: `${VIEW - x(to)}%` }}
          className="pointer-events-none absolute inset-y-0 right-0 bg-paper/65"
        />
        <Playhead
          label="Compare from"
          index={from}
          end={end}
          text={fmt.date(data.dates[from]!)}
          top={y(net[from]!)}
          onMove={(index) => onMove('from', index)}
        />
        <Playhead
          label="Balances on"
          isMain
          index={to}
          end={end}
          text={fmt.date(data.dates[to]!)}
          top={y(net[to]!)}
          onMove={(index) => onMove('to', index)}
        />
      </div>
      <div aria-hidden className="relative h-6 text-xs text-muted">
        {years.map(({ date, i }) => (
          <span key={date} className="absolute top-1 pl-1.5" style={{ left: `${x(i)}%` }}>
            {Number(date.slice(0, 4)) + 1}
          </span>
        ))}
      </div>
    </div>
  );
}

const KEY_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -12,
  PageUp: 12,
  Home: -Infinity,
  End: Infinity,
};

function Playhead({
  label,
  index,
  end,
  text,
  top,
  isMain = false,
  onMove,
}: {
  label: string;
  index: number;
  end: number;
  text: string;
  top: number;
  isMain?: boolean;
  onMove: (index: number) => void;
}) {
  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    onMove(index + step);
  };
  const isLate = index > end * 0.85;
  return (
    <motion.div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={end}
      aria-valuenow={index}
      aria-valuetext={text}
      onKeyDown={onKeyDown}
      initial={false}
      animate={{ left: `${(index / end) * VIEW}%` }}
      className="absolute inset-y-0 -ml-3 w-6"
    >
      <span
        className={`absolute inset-y-0 left-1/2 border-l ${isMain ? 'border-accent' : 'border-dashed border-ink-soft'}`}
      />
      <motion.span
        initial={false}
        animate={{ top: `${top}%` }}
        className={`absolute left-1/2 -mt-1.5 -ml-1.5 size-3 rounded-full ring-2 ring-paper ${isMain ? 'bg-accent' : 'bg-ink-soft'}`}
      />
      <span
        className={`absolute top-1.5 rounded-md px-1.5 py-0.5 text-xs whitespace-nowrap tabular-nums ${isLate ? 'right-4' : 'left-4'} ${isMain ? 'bg-accent-tint text-accent-ink' : 'mt-6 bg-sunken text-ink-soft'}`}
      >
        {text}
      </span>
    </motion.div>
  );
}
