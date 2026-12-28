'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import type { Formatter } from '@/lib/format';
import { rowChangeText, spokenChange } from './card-change';
import { RING_LIST_CLASS } from './card-layout';
import { percent } from './part-words';
import { EDGE_WIDTH } from './ring-band';
import type { RingPart, RingStretch } from './ring-parts';

/** The swatch dot's radius, filling its 10-unit box. */
const SWATCH_RADIUS = 5;

/** A swatch, a name, then an amount and its share, once per stretch: every row on one grid. */
const SINGLE_COLUMNS = 'grid-cols-[auto_minmax(0,1fr)_auto_auto]';
const COMPARED_COLUMNS = 'grid-cols-[auto_minmax(0,1fr)_auto_auto_auto_auto]';
const SUBGRID_CLASS = 'col-span-full grid grid-cols-subgrid';

const wholeAmount = (minor: number, fmt: Formatter) => fmt.amount(minor, { isWhole: true });

interface RingListProps {
  parts: RingPart[];
  isCompared: boolean;
  active: string | null;
  onPoint: (key: string, isPointing: boolean) => void;
}

/**
 * Every part of the rings as text: its own name, its amount without the Currency the hole names
 * and its share, over the Period and, when compared, over the Comparison period. A row opens its
 * part's Transactions.
 */
export function RingList({ parts, isCompared, active, onPoint }: RingListProps) {
  return (
    <div
      className={`grid gap-x-2 ${isCompared ? COMPARED_COLUMNS : SINGLE_COLUMNS} ${RING_LIST_CLASS}`}
    >
      {isCompared && (
        // Each row's own words name both stretches.
        <div aria-hidden className={`${SUBGRID_CLASS} px-2 pb-1 text-right text-xs text-muted`}>
          <span className="col-start-3 col-end-5">Now, outer</span>
          <span className="col-start-5 col-end-7 pl-2">Then, inner</span>
        </div>
      )}
      <ul data-testid="ring-list" className={SUBGRID_CLASS}>
        {parts.map((part) => (
          <li
            key={part.key}
            className={SUBGRID_CLASS}
            onMouseEnter={() => onPoint(part.key, true)}
            onMouseLeave={() => onPoint(part.key, false)}
          >
            <PartRow
              part={part}
              isCompared={isCompared}
              isActive={active === part.key}
              onFocus={(isFocused) => onPoint(part.key, isFocused)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A row in words: "Living › Car 540 9%, then 1'320 18%, change -780". */
function spokenRow(part: RingPart, isCompared: boolean, fmt: Formatter): string {
  const said = (stretch: RingStretch | null) =>
    stretch ? `${wholeAmount(stretch.value, fmt)} ${percent(stretch.share)}` : 'none';
  const then = isCompared ? `, then ${said(part.then)}` : '';
  const now = part.now ? said(part.now) : 'none now';
  return `${part.fullName} ${now}${then}${spokenChange(part.change ?? undefined, fmt)}`;
}

/** A row's tooltip: its full name, or each Category that has nothing now with its change. */
const tooltipOf = (part: RingPart, fmt: Formatter): string =>
  part.gone?.map(({ label, change }) => `${label} ${rowChangeText(change, fmt)}`).join('\n') ??
  part.fullName;

interface PartRowProps {
  part: RingPart;
  isCompared: boolean;
  isActive: boolean;
  onFocus: (isFocused: boolean) => void;
}

function PartRow({ part, isCompared, isActive, onFocus }: PartRowProps) {
  const fmt = useFormatter();
  const spoken = spokenRow(part, isCompared, fmt);
  const look = `${SUBGRID_CLASS} items-center rounded-md px-2 py-1.5 text-sm pointer-coarse:py-3 ${isActive ? 'bg-sunken' : ''}`;
  const cells = (
    <>
      <Swatch part={part} />
      <span className={`truncate ${part.now ? '' : 'text-muted'}`}>{part.name}</span>
      <StretchCells stretch={part.now} />
      {isCompared && <StretchCells stretch={part.then} isEarlier />}
    </>
  );
  if (!part.href)
    return (
      <div title={tooltipOf(part, fmt)} className={look}>
        <span className="sr-only">{spoken}</span>
        <div aria-hidden className="contents">
          {cells}
        </div>
      </div>
    );
  return (
    <Link
      href={part.href}
      title={part.fullName}
      aria-label={spoken}
      className={look}
      onFocus={() => onFocus(true)}
      onBlur={() => onFocus(false)}
    >
      {cells}
    </Link>
  );
}

/** An SVG dot, so it takes the part's own look, Unclassified's edge included. */
function Swatch({ part }: { part: RingPart }) {
  const edgeWidth = part.isUnclassified ? EDGE_WIDTH : 0;
  return (
    <svg viewBox="0 0 10 10" className="h-2.5 w-2.5" aria-hidden>
      {/* An edged dot shrinks by half its edge, so the edge stays inside the box. */}
      <circle
        cx={SWATCH_RADIUS}
        cy={SWATCH_RADIUS}
        r={SWATCH_RADIUS - edgeWidth / 2}
        className={part.isUnclassified ? 'stroke-warning' : ''}
        style={{ fill: part.fill }}
        strokeWidth={edgeWidth}
      />
    </svg>
  );
}

interface StretchCellsProps {
  /** Null when nothing was booked over it: a dash. */
  stretch: RingStretch | null;
  isEarlier?: boolean;
}

/** An amount and its share, the Comparison period's quieter. */
function StretchCells({ stretch, isEarlier = false }: StretchCellsProps) {
  const fmt = useFormatter();
  if (!stretch) return <span className="col-span-2 text-right text-muted">–</span>;
  return (
    <>
      <span className={`text-right tabular-nums ${isEarlier ? 'pl-2 text-muted' : ''}`}>
        {wholeAmount(stretch.value, fmt)}
      </span>
      <span className="text-right text-xs text-muted tabular-nums">{percent(stretch.share)}</span>
    </>
  );
}
