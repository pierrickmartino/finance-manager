'use client';

import { Toolbar } from '@/components/toolbar';
import { TotalAmount } from '@/components/total-amount';
import { Icon } from '@/components/app-shell/icon';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import {
  GHOST_BUTTON_CLASS,
  HEADLINE_AMOUNT_CLASS,
  TILE_RADIUS,
  FIGURE_LABEL_CLASS,
} from '@/components/surface';
import { squarify } from '@/lib/reporting/treemap';
import {
  levelOfPayee,
  mapLevels,
  moneyOutOf,
  payeesBySide,
  totalMoneyOut,
  type MapPayee,
} from './map-model';
import { levelLayoutId } from './motion';
import { PayeeStrip } from './payee-strip';
import { GAP_PX, PayeeTile, SmallerTile } from './payee-tile';
import type { MapSize } from './use-map-size';

/** The smaller Payees' tile, at its least, against the smallest Payee's: its name is longer. */
const SMALLER_TILE_ROOM = 2;

interface PayeesOnMapProps {
  /** The Payees the filter shows. */
  payees: readonly MapPayee[];
  /** Every Payee's money out together, which a share is of. */
  allOutMinor: number;
  size: MapSize;
  periodLabel: string;
  openId: string | undefined;
  query: string;
  hrefOf: (payeeId: string) => string;
  filter: ReactNode;
}

/** The filter, the figure over the map, the map itself, and the Payees it has no tile for. */
export function PayeesOnMap(props: PayeesOnMapProps) {
  const { payees, allOutMinor, size, periodLabel, openId, query, hrefOf, filter } = props;
  const [pointedId, setPointedId] = useState<string | null>(null);
  /** The map zoomed to, under the filter it was zoomed for: another filter starts over. */
  const [zoom, setZoom] = useState<{ level: number; query: string } | null>(null);

  /** The Payee last open under this filter: closing it leaves the map it is drawn on. */
  const [lastOpen, setLastOpen] = useState<{ id: string; query: string } | null>(null);
  if (openId !== undefined && (lastOpen?.id !== openId || lastOpen.query !== query)) {
    setLastOpen({ id: openId, query });
  }
  const shownId = openId ?? (lastOpen?.query === query ? lastOpen.id : undefined);

  const { out, into, even, idle } = payeesBySide(payees);
  const levels = mapLevels(out, size.smallestShare);
  const asked = zoom?.query === query ? zoom.level : levelOfPayee(levels, shownId);
  const level = Math.min(asked, Math.max(0, levels.length - 1));
  const goTo = (next: number) => {
    setPointedId(null);
    setZoom({ level: next, query });
  };

  return (
    <>
      <Toolbar>{filter}</Toolbar>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <Readout
          pointed={out.find(({ id }) => id === pointedId)}
          outMinor={totalMoneyOut(out)}
          allOutMinor={allOutMinor}
          periodLabel={periodLabel}
        />
        {level > 0 && (
          <button type="button" onClick={() => goTo(level - 1)} className={GHOST_BUTTON_CLASS}>
            <Icon name="arrowLeft" />
            Larger Payees
          </button>
        )}
      </div>
      {payees.length === 0 && (
        <p className="text-sm text-muted">
          {query.trim()
            ? `No Payee matches "${query.trim()}".`
            : 'No Payees yet. Add one, or type a new one on a Transaction.'}
        </p>
      )}
      {levels[level] && (
        <Tiles
          tiles={levels[level]}
          smaller={levels.slice(level + 1).flat()}
          level={level}
          size={size}
          hrefOf={hrefOf}
          onPoint={setPointedId}
          onZoom={() => goTo(level + 1)}
        />
      )}
      <PayeeStrip label="Money in" payees={into} hrefOf={hrefOf} />
      <PayeeStrip label="Money in and out even" payees={even} hrefOf={hrefOf} />
      <PayeeStrip label="Nothing in the Period" payees={idle} hrefOf={hrefOf} />
    </>
  );
}

interface ReadoutProps {
  pointed: MapPayee | undefined;
  outMinor: number;
  allOutMinor: number;
  periodLabel: string;
}

/** The money out the map draws, or the pointed tile's with its share of all of it. */
function Readout({ pointed, outMinor, allOutMinor, periodLabel }: ReadoutProps) {
  const fmt = useFormatter();
  const share = pointed && allOutMinor > 0 ? moneyOutOf(pointed) / allOutMinor : null;
  return (
    <p className="flex min-w-0 flex-col">
      <span className={`truncate ${FIGURE_LABEL_CLASS}`}>
        {pointed?.name ?? 'Money out'}
        {share !== null && ` · ${fmt.percent(share)} of money out`}
        {` · ${periodLabel}`}
      </span>
      <span className={HEADLINE_AMOUNT_CLASS}>
        <TotalAmount minor={pointed ? moneyOutOf(pointed) : outMinor} fmt={fmt} isRolling />
      </span>
    </p>
  );
}

interface TilesProps {
  tiles: readonly MapPayee[];
  /** The Payees left to the maps after this one. */
  smaller: readonly MapPayee[];
  level: number;
  size: MapSize;
  hrefOf: (payeeId: string) => string;
  onPoint: (payeeId: string | null) => void;
  onZoom: () => void;
}

function Tiles({ tiles, smaller, level, size, hrefOf, onPoint, onZoom }: TilesProps) {
  const smallerOut = totalMoneyOut(smaller);
  // However little they cost, the smaller Payees' tile keeps room for its name.
  const leastOut = totalMoneyOut(tiles) * size.smallestShare * SMALLER_TILE_ROOM;
  const areas = [
    ...tiles.map(moneyOutOf),
    ...(smaller.length > 0 ? [Math.max(smallerOut, leastOut)] : []),
  ];
  const rects = squarify(areas, size.width, size.height);
  const smallerRect = rects[tiles.length];
  return (
    <div className="relative" style={{ height: size.height, margin: -GAP_PX / 2 }}>
      {level > 0 && (
        // The "smaller Payees" tile, grown into the ground of its own map.
        <motion.div
          key={level}
          aria-hidden
          layoutId={levelLayoutId(level)}
          style={{ borderRadius: TILE_RADIUS }}
          className="absolute inset-0 border border-dashed border-rule-strong"
        />
      )}
      <ul>
        <AnimatePresence initial={false}>
          {tiles.map((payee, i) => {
            const rect = rects[i];
            return (
              rect && (
                <PayeeTile
                  key={payee.id}
                  payee={payee}
                  rect={rect}
                  size={size}
                  href={hrefOf(payee.id)}
                  onPoint={onPoint}
                />
              )
            );
          })}
        </AnimatePresence>
        {smallerRect && (
          <SmallerTile
            key={`smaller-${level}`}
            count={smaller.length}
            totalMinor={-smallerOut}
            layoutId={levelLayoutId(level + 1)}
            rect={smallerRect}
            size={size}
            onZoom={onZoom}
          />
        )}
      </ul>
    </div>
  );
}
