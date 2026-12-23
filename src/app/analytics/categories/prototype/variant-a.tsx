'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { RollingAmount } from '@/components/rolling-amount';
import { GHOST_BUTTON_CLASS, SURFACE_CLASS } from '@/components/surface';
import { FIGURE_LINK_CLASS } from '../../card/figure-link';
import { firstType, largestOf, typesOf, valueAt, type Group, type Row } from './model';
import { Moving, TypeToggle, useMoney, type VariantProps } from './parts';

/**
 * PROTOTYPE A, "Tiles": what is big? A bento of Category groups, larger where more money went.
 * Pointing at an Interval in one tile reads every tile at that Interval; opening a tile brings it
 * to the front at full width with its Categories while the others close ranks around it.
 */
export function VariantA({ map, controls }: VariantProps) {
  const types = typesOf(map);
  const [typeLabel, setTypeLabel] = useState(firstType(types));
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  const type = types.find(({ label }) => label === typeLabel) ?? types[0]!;
  const open = type.groups.find((group) => group.key === openKey);
  const others = type.groups.filter((group) => group !== open);
  const ordered = open ? [open, ...others] : others;

  return (
    <Moving>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <TypeToggle types={types} value={type.label} onChange={setTypeLabel} />
          <p className="text-sm text-muted" aria-live="polite">
            {pointed === null
              ? 'Totals over the Period, in CHF'
              : `${map.columns[pointed]!.fullLabel}, in CHF`}
          </p>
          <div className="ml-auto">{controls}</div>
        </div>
        <ul
          aria-label={`${type.label} groups`}
          onPointerLeave={() => setPointed(null)}
          className="grid auto-rows-[minmax(10rem,auto)] grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {ordered.map((group, index) => (
              <Tile
                key={group.key}
                group={group}
                map={map}
                isOpen={group === open}
                span={
                  group === open
                    ? 'col-span-full'
                    : spanOf(index - (open ? 1 : 0), others.length, !open)
                }
                isUnclassified={type.isUnclassified}
                pointed={pointed}
                onPoint={setPointed}
                onToggle={() => setOpenKey(group === open ? null : group.key)}
              />
            ))}
          </AnimatePresence>
        </ul>
      </div>
    </Moving>
  );
}

/** A tile's place by rank: a lead with two beside it, then threes, the last row always full. */
function spanOf(rank: number, count: number, hasLead: boolean): string {
  const lead = hasLead && count >= 3 ? 3 : 0;
  if (rank < lead) return rank === 0 ? 'lg:col-span-3 lg:row-span-2' : 'lg:col-span-3';
  const over = (count - lead) % 3;
  if (over > 0 && rank >= count - over) return over === 1 ? 'lg:col-span-6' : 'lg:col-span-3';
  return 'lg:col-span-2';
}

interface TileProps {
  group: Group;
  map: VariantProps['map'];
  isOpen: boolean;
  span: string;
  isUnclassified: boolean;
  pointed: number | null;
  onPoint: (column: number) => void;
  onToggle: () => void;
}

function Tile({ group, map, isOpen, span, isUnclassified, pointed, onPoint, onToggle }: TileProps) {
  const money = useMoney();
  const cell = pointed === null ? null : group.cells[pointed];
  const value = pointed === null ? (group.total ?? 0) : (cell?.value ?? 0);
  const isEmpty = pointed !== null && !cell;
  const canOpen = group.children.length > 0;
  return (
    <motion.li
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{ borderRadius: 10 }}
      className={`group/tile relative flex min-w-0 flex-col gap-3 overflow-hidden p-4 ${SURFACE_CLASS} ${span} ${
        isOpen ? 'z-10' : canOpen ? 'hover:border-rule-strong' : ''
      }`}
    >
      <motion.div layout="position" className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-medium text-ink-soft">
            {canOpen ? (
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={onToggle}
                // The whole closed tile opens it.
                className={isOpen ? '' : 'after:absolute after:inset-0'}
              >
                {group.name}
              </button>
            ) : (
              group.name
            )}
          </h2>
          <p className="mt-1 font-display text-2xl tracking-tight tabular-nums">
            <Link
              href={cell?.href ?? group.totalHref}
              title={money.full(value)}
              className={`relative z-10 ${FIGURE_LINK_CLASS}`}
            >
              <RollingAmount text={isEmpty ? '—' : money.whole(value)} />
            </Link>
          </p>
        </div>
        {isOpen ? (
          <button type="button" onClick={onToggle} className={GHOST_BUTTON_CLASS}>
            Close
          </button>
        ) : (
          group.average !== null && (
            <p className="shrink-0 text-right text-xs text-muted tabular-nums">
              {money.whole(group.average)}
              <span className="block">per {map.interval}</span>
            </p>
          )
        )}
      </motion.div>
      <motion.div layout="position" className="relative z-10 mt-auto min-h-14 flex-1">
        <Bars
          row={group}
          map={map}
          isUnclassified={isUnclassified}
          pointed={pointed}
          onPoint={onPoint}
          onPick={canOpen && !isOpen ? onToggle : undefined}
        />
      </motion.div>
      {isOpen && (
        <motion.ul
          layout="position"
          className="flex flex-col divide-y divide-rule border-t border-rule"
        >
          {group.children.map((child) => (
            <CategoryLine
              key={child.key}
              row={child}
              scale={largestOf(group.children)}
              map={map}
              pointed={pointed}
              onPoint={onPoint}
            />
          ))}
        </motion.ul>
      )}
    </motion.li>
  );
}

interface BarsProps {
  row: Row;
  map: VariantProps['map'];
  /** What a full bar stands for; the row's own largest without it. */
  scale?: number;
  isUnclassified?: boolean;
  pointed: number | null;
  onPoint: (column: number) => void;
  onPick?: () => void;
}

/** One bar per Interval; decorative unless each opens its Transactions (`onPick` absent). */
function Bars({ row, map, scale, isUnclassified, pointed, onPoint, onPick }: BarsProps) {
  const money = useMoney();
  const full = scale ?? largestOf([row]);
  const fill = isUnclassified ? 'bg-warning' : 'bg-ramp-3';
  return (
    <div
      className={`flex h-full min-h-[inherit] items-stretch ${onPick ? 'cursor-pointer' : ''}`}
      onClick={onPick}
    >
      {map.columns.map((column, c) => {
        const cell = row.cells[c];
        const height = (Math.abs(valueAt(row, c)) / full) * 100;
        const bar = (
          <motion.span
            className={`block w-full rounded-sm transition-opacity ${cell && cell.value < 0 ? 'bg-ramp-below' : fill} ${
              pointed !== null && pointed !== c ? 'opacity-35' : ''
            } ${column.isPartial ? 'outline outline-1 -outline-offset-1 outline-rule-strong brightness-75' : ''}`}
            initial={false}
            animate={{ height: `${cell ? Math.max(height, 3) : 0}%` }}
          />
        );
        const slot = 'flex min-w-0 flex-1 items-end px-px';
        return cell && !onPick ? (
          <Link
            key={column.fullLabel}
            href={cell.href}
            aria-label={`${row.label}, ${column.fullLabel}: ${money.full(cell.value)}`}
            title={`${column.fullLabel}: ${money.full(cell.value)}`}
            onPointerEnter={() => onPoint(c)}
            onFocus={() => onPoint(c)}
            className={slot}
          >
            {bar}
          </Link>
        ) : (
          <span
            key={column.fullLabel}
            aria-hidden
            onPointerEnter={() => onPoint(c)}
            className={slot}
          >
            {bar}
          </span>
        );
      })}
    </div>
  );
}

interface CategoryLineProps {
  row: Row;
  scale: number;
  map: VariantProps['map'];
  pointed: number | null;
  onPoint: (column: number) => void;
}

function CategoryLine({ row, scale, map, pointed, onPoint }: CategoryLineProps) {
  const money = useMoney();
  const cell = pointed === null ? null : row.cells[pointed];
  const value = pointed === null ? (row.total ?? 0) : (cell?.value ?? 0);
  const isEmpty = pointed !== null && !cell;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[9rem_minmax(0,1fr)_6rem_6rem]">
      <span className="truncate text-sm">{row.name}</span>
      <div className="order-last col-span-full h-9 min-h-9 sm:order-none sm:col-span-1">
        <Bars row={row} map={map} scale={scale} pointed={pointed} onPoint={onPoint} />
      </div>
      <Link
        href={cell?.href ?? row.totalHref}
        title={money.full(value)}
        className={`justify-self-end text-sm font-medium tabular-nums ${FIGURE_LINK_CLASS}`}
      >
        <RollingAmount text={isEmpty ? '—' : money.whole(value)} />
      </Link>
      <span className="hidden text-right text-xs text-muted tabular-nums sm:block">
        {row.average === null ? '—' : `${money.whole(row.average)} / ${map.interval}`}
      </span>
    </li>
  );
}
