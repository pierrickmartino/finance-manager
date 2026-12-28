'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import {
  capitalRows,
  earlierAmount,
  type CapitalRow,
  type EarlierAmount,
} from '@/lib/analytics/capital-rows';
import type {
  AmountChange,
  CapitalDirection,
  CapitalDirectionChanges,
  CapitalMovementsCard,
  LinkedTotal,
} from '@/lib/analytics/cards';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { rowChangeText, spokenChange } from './card-change';
import { flowTone } from './flow-tones';
import { useMoney } from './marks';
import { ownName, percent } from './part-words';

/** A swatch, a name, then the figures: an amount and its share, or Now, Then and Change. */
const SINGLE_COLUMNS = 'grid-cols-[auto_minmax(0,1fr)_auto_auto]';
const COMPARED_COLUMNS = 'grid-cols-[auto_minmax(0,1fr)_auto_auto_auto]';
const SUBGRID_CLASS = 'col-span-full grid grid-cols-subgrid';
const ROW_CLASS = `${SUBGRID_CLASS} items-center rounded-md px-2 py-1.5 pointer-coarse:py-3`;

const DIRECTION_NAMES: Record<CapitalDirection, string> = { out: 'Money out', in: 'Money in' };

const wholeAmount = (minor: number, fmt: Formatter) => fmt.amount(minor, { isWhole: true });

/** What a row's accessible name ends with: ", then 20'000, change +60'000"; nothing uncompared. */
function spokenEarlier(earlier: EarlierAmount | null, fmt: Formatter): string {
  if (!earlier) return '';
  const then = earlier.value === 0 ? 'none' : wholeAmount(earlier.value, fmt);
  return `, then ${then}${spokenChange(earlier.change, fmt)}`;
}

/**
 * Capital movements as a statement (docs/design-system/charts.md, "Capital movements"): money out
 * by Category, money in, then the net, each over the Period and, when compared, over the
 * Comparison period with its change. Every row is on one grid, so each column reads down.
 */
export function CapitalList({ card }: { card: CapitalMovementsCard }) {
  const { changes } = card.comparison;
  return (
    <div
      className={`grid gap-x-2 text-sm @lg:gap-x-4 ${changes ? COMPARED_COLUMNS : SINGLE_COLUMNS}`}
    >
      {changes && (
        // Each row's own words name both stretches.
        <div aria-hidden className={`${SUBGRID_CLASS} px-2 pb-1 text-right ${GROUP_LABEL_CLASS}`}>
          <span className="col-span-2 text-left">in {BASE_CURRENCY}</span>
          <span>Now</span>
          <span>Then</span>
          <span>Change</span>
        </div>
      )}
      <DirectionRows card={card} direction="out" changes={changes?.out} />
      <DirectionRows card={card} direction="in" changes={changes?.in} />
      <div className={`${SUBGRID_CLASS} border-t border-rule-strong pt-1 font-semibold`}>
        <TotalRow name="Net" total={card.net} change={changes?.net} />
      </div>
    </div>
  );
}

interface DirectionRowsProps {
  card: CapitalMovementsCard;
  direction: CapitalDirection;
  /** Against the Comparison period; undefined when not compared. */
  changes: CapitalDirectionChanges | undefined;
}

/** One direction: its total, then a row per Category. Left out when nothing moved that way. */
function DirectionRows({ card, direction, changes }: DirectionRowsProps) {
  const rows = capitalRows(card.series, direction, changes);
  if (rows.length === 0) return null;
  const name = DIRECTION_NAMES[direction];
  return (
    <div className={`${SUBGRID_CLASS} mb-2 ${changes ? 'border-t border-rule pt-1' : ''}`}>
      <div className={`${SUBGRID_CLASS} font-medium`}>
        <TotalRow name={name} total={card[direction]} change={changes?.total} />
      </div>
      <ul aria-label={name} className={SUBGRID_CLASS}>
        {rows.map((row) => (
          <li key={row.key} className={SUBGRID_CLASS}>
            <CategoryRow row={row} direction={direction} />
          </li>
        ))}
      </ul>
    </div>
  );
}

interface TotalRowProps {
  name: string;
  total: LinkedTotal;
  change: AmountChange | undefined;
}

/** A direction's total or the net. It names the Currency itself when no column head does. */
function TotalRow({ name, total, change }: TotalRowProps) {
  const fmt = useFormatter();
  const money = useMoney();
  const now = total.value ?? 0;
  const earlier = change ? earlierAmount(now, change) : null;
  return (
    <Link
      href={total.href}
      aria-label={`${name} ${money(now)}${spokenEarlier(earlier, fmt)}`}
      className={`${ROW_CLASS} hover:bg-sunken`}
    >
      <span className="col-span-2">{name}</span>
      {earlier ? (
        <ComparedCells now={now} earlier={earlier} />
      ) : (
        <span className="col-span-2 text-right tabular-nums">{money(now)}</span>
      )}
    </Link>
  );
}

/** A Category's amounts, opening its Transactions; one with nothing now has none to open. */
function CategoryRow({ row, direction }: { row: CapitalRow; direction: CapitalDirection }) {
  const fmt = useFormatter();
  const { label, slot, now, earlier } = row;
  const said = now ? `${wholeAmount(now.total, fmt)} ${percent(now.share)}` : 'none now';
  const spoken = `${label} ${said}${spokenEarlier(earlier, fmt)}`;
  const cells: ReactNode = (
    <>
      <span
        aria-hidden
        className="size-2.5 rounded-full"
        style={{ backgroundColor: flowTone(direction, slot) }}
      />
      <span className="truncate">{ownName(label)}</span>
      {earlier ? (
        <ComparedCells now={now?.total ?? 0} earlier={earlier} />
      ) : (
        now && <ShareCells total={now.total} share={now.share} />
      )}
    </>
  );
  if (!now)
    return (
      <div title={label} className={`${ROW_CLASS} text-muted`}>
        <span className="sr-only">{spoken}</span>
        <div aria-hidden className="contents">
          {cells}
        </div>
      </div>
    );
  return (
    <Link
      href={now.href}
      title={label}
      aria-label={spoken}
      className={`${ROW_CLASS} hover:bg-sunken`}
    >
      {cells}
    </Link>
  );
}

/** Now, Then and Change; a dash where nothing was booked. */
function ComparedCells({ now, earlier }: { now: number; earlier: EarlierAmount }) {
  const fmt = useFormatter();
  const written = (minor: number) => (minor === 0 ? '–' : wholeAmount(minor, fmt));
  return (
    <>
      <span className="text-right tabular-nums">{written(now)}</span>
      <span className="text-right font-normal text-muted tabular-nums">
        {written(earlier.value)}
      </span>
      <span className="text-right font-normal tabular-nums">
        {rowChangeText(earlier.change, fmt)}
      </span>
    </>
  );
}

/** Not compared: the amount and its share of its direction. */
function ShareCells({ total, share }: { total: number; share: number }) {
  const fmt = useFormatter();
  return (
    <>
      <span className="text-right tabular-nums">{wholeAmount(total, fmt)}</span>
      <span className="text-right text-muted tabular-nums">{percent(share)}</span>
    </>
  );
}
