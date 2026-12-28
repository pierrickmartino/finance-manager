'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { ROW_LINK_CLASS } from '@/components/surface';
import { toneOf } from '../key-figure-change';
import { rowChangeText } from './card-change';
import { EARLIER_RING, RING, RING_LAYOUT_CLASS, RING_SIZE_CLASS } from './card-layout';
import { useMoney } from './marks';
import { percent } from './part-words';
import { RingBand } from './ring-band';
import { RingList } from './ring-list';
import type { RingPart } from './ring-parts';

/**
 * A breakdown by Category's mark (docs/design-system/charts.md, "Rings"): a ring of its parts in
 * the ramp, what is still Unclassified last in `warning-tint` edged in `warning`; inside it, when
 * compared, a thinner ring of the same parts over the Comparison period (ADR-0061); the total in
 * the hole; and beside or below it (by the Card's width) a list of every part with its amount and
 * share. Pointing at a slice or a row, or focusing a row, shows that part in the hole with its
 * change.
 */

interface RingTotal {
  /** "Spent", "Received". */
  label: string;
  /** Every Transaction in the ring. */
  href: string;
  now: number;
}

interface DonutRingProps {
  parts: RingPart[];
  total: RingTotal;
  /** Over the Comparison period; null when not compared. */
  earlierTotal: number | null;
}

const HOLE_AMOUNT_CLASS = 'font-display text-2xl tracking-tight tabular-nums';

export function DonutRing({ parts, total, earlierTotal }: DonutRingProps) {
  const [active, setActive] = useState<string | null>(null);
  const isCompared = earlierTotal !== null;
  const shown = parts.find(({ key }) => key === active);
  const point = (key: string, isPointing: boolean) =>
    setActive((current) => (isPointing ? key : current === key ? null : current));
  const band = { parts, active, onPoint: point };

  return (
    <figure className={RING_LAYOUT_CLASS}>
      <div data-testid="ring" className={`relative mx-auto shrink-0 ${RING_SIZE_CLASS}`}>
        <svg viewBox={`0 0 ${RING.size} ${RING.size}`} className="h-full w-full" aria-hidden>
          <RingBand {...band} of="now" geometry={RING} />
          {isCompared && <RingBand {...band} of="then" geometry={EARLIER_RING} />}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {shown ? (
            <PartInHole part={shown} isCompared={isCompared} />
          ) : (
            <TotalInHole total={total} earlierTotal={earlierTotal} />
          )}
        </div>
      </div>
      <RingList parts={parts} isCompared={isCompared} active={active} onPoint={point} />
    </figure>
  );
}

/** The total, opening every Transaction in the ring, over what it was. */
function TotalInHole({ total, earlierTotal }: Pick<DonutRingProps, 'total' | 'earlierTotal'>) {
  const money = useMoney();
  return (
    <>
      <Link
        href={total.href}
        className={`pointer-events-auto flex flex-col items-center rounded-md px-2 ${ROW_LINK_CLASS}`}
      >
        <span className="text-xs text-muted">{total.label}</span>
        <span className={HOLE_AMOUNT_CLASS}>{money(total.now)}</span>
      </Link>
      {earlierTotal !== null && <ThenLine amount={earlierTotal} />}
    </>
  );
}

/** The part pointed at: its amount, what it was and its change; its share when not compared. */
function PartInHole({ part, isCompared }: { part: RingPart; isCompared: boolean }) {
  const money = useMoney();
  const fmt = useFormatter();
  return (
    // Its row says the same to assistive technology.
    <span className="flex flex-col items-center" aria-hidden>
      <span className="max-w-24 truncate text-xs text-muted">{part.name}</span>
      <span className={HOLE_AMOUNT_CLASS}>{money(part.now?.value ?? 0)}</span>
      {isCompared ? (
        <ThenLine amount={part.then?.value ?? 0} />
      ) : (
        <span className="text-xs text-muted">{percent(part.now?.share ?? 0)}</span>
      )}
      {part.change && (
        <span className={`text-xs tabular-nums ${toneOf(part.change.isGood)}`}>
          {rowChangeText(part.change, fmt)}
        </span>
      )}
    </span>
  );
}

function ThenLine({ amount }: { amount: number }) {
  const fmt = useFormatter();
  return (
    <span className="text-xs text-muted tabular-nums">
      then {fmt.amount(amount, { isWhole: true })}
    </span>
  );
}
