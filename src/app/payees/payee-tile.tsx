'use client';

import { TotalAmount } from '@/components/total-amount';
import { motion } from 'motion/react';
import Link, { useLinkStatus } from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { TILE_RADIUS } from '@/components/surface';
import { moneyOutScale } from '@/lib/reporting/interval-scale';
import type { Rect } from '@/lib/reporting/treemap';
import type { MapPayee } from './map-model';
import { barsLayoutId, tileLayoutId } from './motion';
import { payeeSparklineText } from './payee-sparkline';
import type { MapSize } from './use-map-size';
import { moneyOutOf } from './map-model';
import { payeeCountText } from './view';

/** The air between two tiles. */
export const GAP_PX = 4;

/** Where a tile sits: across by share of the width, so it holds before the map is measured. */
export function tileStyle({ x, y, w, h }: Rect, { width }: MapSize) {
  return {
    left: `calc(${(x / width) * 100}% + ${GAP_PX / 2}px)`,
    top: y + GAP_PX / 2,
    width: `calc(${(w / width) * 100}% - ${GAP_PX}px)`,
    height: Math.max(0, h - GAP_PX),
    borderRadius: TILE_RADIUS,
  };
}

/** What a tile of this size has room to show; assistive technology hears all of it always. */
function roomIn({ w, h }: Rect) {
  return {
    hasName: w > 44 && h > 28,
    hasTotal: w > 80 && h > 52,
    isHeadline: w > 200 && h > 120,
    hasBars: w > 70 && h > 84,
  };
}

interface PayeeTileProps {
  payee: MapPayee;
  rect: Rect;
  size: MapSize;
  href: string;
  onPoint: (payeeId: string | null) => void;
}

/**
 * A Payee on the map: as large as its money out, its Intervals as bars along its foot. It is one
 * link, and grows into the Payee's detail.
 */
export function PayeeTile({ payee, rect, size, href, onPoint }: PayeeTileProps) {
  const fmt = useFormatter();
  const { hasName, hasTotal, isHeadline, hasBars } = roomIn(rect);
  const descriptionId = `payee-intervals-${payee.id}`;
  return (
    <motion.li
      layoutId={tileLayoutId(payee.id)}
      style={tileStyle(rect, size)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onPointerEnter={() => onPoint(payee.id)}
      onPointerLeave={() => onPoint(null)}
      className="group absolute overflow-hidden border border-rule bg-surface hover:border-accent hover:bg-sunken"
    >
      {hasBars && <TileBars payee={payee} />}
      <Link
        href={href}
        scroll={false}
        prefetch={false}
        data-payee={payee.id}
        aria-describedby={descriptionId}
        onFocus={() => onPoint(payee.id)}
        onBlur={() => onPoint(null)}
        className="absolute inset-0 cursor-zoom-in rounded-lg p-2 focus-visible:-outline-offset-2"
      >
        <PendingEdge />
        <motion.span layout="position" className="flex w-full flex-col">
          <span className={hasName ? 'truncate text-sm font-medium' : 'sr-only'}>{payee.name}</span>{' '}
          <span
            className={
              !hasTotal
                ? 'sr-only'
                : isHeadline
                  ? 'font-display text-lg sm:text-2xl tabular-nums'
                  : 'text-xs text-muted tabular-nums'
            }
          >
            <TotalAmount minor={moneyOutOf(payee)} fmt={fmt} />
          </span>
        </motion.span>
      </Link>
      {/* Hidden, yet read as the tile's description: the count in full, the Intervals as text. */}
      <span id={descriptionId} hidden>
        {`${payeeCountText(payee.transactionCount)}. ${payeeSparklineText(payee.intervals, fmt)}`}
      </span>
    </motion.li>
  );
}

/** The tile's edge while its detail is read, so a click shows at once. */
function PendingEdge() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span aria-hidden className="absolute inset-0 rounded-lg border border-accent" />
  ) : null;
}

/**
 * The Payee's money out by Interval along the tile's foot, at its own scale; an Interval with a
 * positive net has no bar here. Decorative: the tile's description has the figures.
 */
function TileBars({ payee }: { payee: MapPayee }) {
  const { out } = moneyOutScale(payee.intervals.map(({ valueMinor }) => valueMinor));
  if (out === 0) return null;
  return (
    <motion.span
      aria-hidden
      data-tile-bars
      layoutId={barsLayoutId(payee.id)}
      className="absolute inset-x-2 bottom-0 flex h-2/5 items-end gap-px"
    >
      {payee.intervals.map(({ key, valueMinor }) => (
        <span
          key={key}
          className="min-w-0 flex-1 rounded-t-sm bg-rule-strong group-hover:bg-faint"
          style={{ height: `${(Math.max(0, -valueMinor) / out) * 100}%` }}
        />
      ))}
    </motion.span>
  );
}

/** Under this width the "smaller Payees" tile can't hold the word "smaller". */
const NARROW_TILE_PX = 80;

interface SmallerTileProps {
  count: number;
  totalMinor: number;
  layoutId: string;
  rect: Rect;
  size: MapSize;
  onZoom: () => void;
}

/** The Payees too small to read here, as one tile: it grows into a map of its own. */
export function SmallerTile({ count, totalMinor, layoutId, rect, size, onZoom }: SmallerTileProps) {
  const fmt = useFormatter();
  const name = `${count} smaller Payee${count === 1 ? '' : 's'}`;
  // Its longest word no longer fits: a count says it, the name kept for assistive technology.
  const isNarrow = rect.w <= NARROW_TILE_PX;
  return (
    <motion.li
      layoutId={layoutId}
      style={tileStyle(rect, size)}
      className="absolute overflow-hidden border border-dashed border-rule-strong hover:border-accent hover:bg-sunken"
    >
      <button
        type="button"
        onClick={onZoom}
        data-zoom-in
        className="absolute inset-0 flex cursor-zoom-in items-start rounded-lg p-2 text-left focus-visible:-outline-offset-2"
      >
        <motion.span layout="position" className="flex flex-col">
          <span className="text-sm font-medium" title={isNarrow ? name : undefined}>
            {isNarrow && <span aria-hidden>+{count}</span>}
            <span className={isNarrow ? 'sr-only' : ''}>{name}</span>
          </span>{' '}
          <span className="text-xs text-muted tabular-nums">
            <TotalAmount minor={moneyOutOf({ totalMinor })} fmt={fmt} />
          </span>
        </motion.span>
      </button>
    </motion.li>
  );
}
