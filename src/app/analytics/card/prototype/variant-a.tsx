'use client';

/* PROTOTYPE, throwaway. A: the mix. The Comparison period is a second ring inside today's, and the
 * list states both amounts; the change itself is said in the hole, for the part pointed at. */

import { useFormatter } from '@/components/formatter-provider';
import { ringArcPath } from '@/lib/reporting/ring';
import { useState } from 'react';
import { toneOf } from '../../key-figure-change';
import { rowChangeText } from '../card-change';
import { RING, RING_LAYOUT_CLASS, RING_LIST_CLASS } from '../card-layout';
import { percent } from '../ring';
import { RowShell } from './row-shell';
import type { ThenAndNow } from './then-and-now';

const NOW_RING = { size: RING.size, outer: 78, inner: 60 };
const THEN_RING = { size: RING.size, outer: 56, inner: 49 };
/** Narrower than today's half, so the two amount columns leave the names room. */
const RING_CLASS = 'aspect-square w-full max-w-64 @md:w-2/5 @md:max-w-none';
const GAP = 0.02;
/** An arc can't close on itself, so a lone part stops just short of the whole turn. */
const TURN = Math.PI * 2 - 0.001;

interface Arc {
  part: ThenAndNow;
  start: number;
  end: number;
}

const sumOf = (parts: ThenAndNow[], of: 'now' | 'then') =>
  parts.reduce((total, part) => total + Math.abs(part[of]), 0);

function arcsOf(parts: ThenAndNow[], of: 'now' | 'then'): Arc[] {
  const whole = sumOf(parts, of);
  return parts
    .map((part, i) => {
      const before = sumOf(parts.slice(0, i), of);
      return {
        part,
        start: (before / whole) * TURN,
        end: ((before + Math.abs(part[of])) / whole) * TURN,
      };
    })
    .filter(({ start, end }) => end - start > GAP);
}

export function VariantA({ parts }: { parts: ThenAndNow[] }) {
  const fmt = useFormatter();
  const [active, setActive] = useState<string | null>(null);
  const whole = (minor: number) => fmt.amount(minor, { isWhole: true });
  const total = (of: 'now' | 'then') => parts.reduce((sum, part) => sum + part[of], 0);
  const shown = parts.find(({ key }) => key === active);
  const now = shown?.now ?? total('now');
  const then = shown?.then ?? total('then');
  const share = (part: ThenAndNow, of: 'now' | 'then') =>
    percent(Math.abs(part[of]) / (sumOf(parts, of) || 1));

  const ring = (of: 'now' | 'then', shape: typeof NOW_RING) =>
    arcsOf(parts, of).map(({ part, start, end }) => (
      <path
        key={part.key}
        d={ringArcPath(start + GAP / 2, end - GAP / 2, shape)}
        style={{ fill: part.fill }}
        opacity={active && active !== part.key ? 0.25 : 1}
        className="transition-opacity"
        onMouseEnter={() => setActive(part.key)}
        onMouseLeave={() => setActive(null)}
      />
    ));

  return (
    <figure className={RING_LAYOUT_CLASS}>
      <div className={`relative mx-auto shrink-0 ${RING_CLASS}`}>
        <svg viewBox={`0 0 ${RING.size} ${RING.size}`} className="h-full w-full" aria-hidden>
          {ring('now', NOW_RING)}
          {ring('then', THEN_RING)}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
          <span className="max-w-28 truncate text-xs text-muted">{shown?.name ?? 'Spent'}</span>
          <span className="font-display text-2xl tracking-tight">{whole(now)}</span>
          <span className="text-xs text-muted">then {whole(then)}</span>
          {shown && (
            <span className={`text-xs ${toneOf(shown.isGood)}`}>
              {rowChangeText({ ...shown, amount: shown.delta }, fmt)}
            </span>
          )}
        </div>
      </div>
      <div className={RING_LIST_CLASS}>
        <div className="grid grid-cols-[1fr_5rem_5rem] gap-2 px-2 pb-1 text-right text-xs text-muted">
          <span />
          <span>Now, outer</span>
          <span>Then, inner</span>
        </div>
        <ul>
          {parts.map((part) => (
            <li
              key={part.key}
              onMouseEnter={() => setActive(part.key)}
              onMouseLeave={() => setActive(null)}
            >
              <RowShell
                part={part}
                label={`${part.fullName}: now ${whole(part.now)}, then ${whole(part.then)}`}
                className="grid grid-cols-[1fr_5rem_5rem] items-center gap-2 py-1.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: part.fill }}
                  />
                  <span className="truncate">{part.name}</span>
                </span>
                <Figure
                  amount={part.now === 0 ? null : whole(part.now)}
                  share={share(part, 'now')}
                />
                <Figure
                  amount={part.then === 0 ? null : whole(part.then)}
                  share={share(part, 'then')}
                  isQuiet
                />
              </RowShell>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

interface FigureProps {
  amount: string | null;
  share: string;
  isQuiet?: boolean;
}

function Figure({ amount, share, isQuiet = false }: FigureProps) {
  if (amount === null) return <span className="text-right text-muted">–</span>;
  return (
    <span className={`flex justify-end gap-1 tabular-nums ${isQuiet ? 'text-muted' : ''}`}>
      {amount}
      <span className="w-7 text-right text-xs leading-5 text-muted">{share}</span>
    </span>
  );
}
