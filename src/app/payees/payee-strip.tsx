'use client';

import { TotalAmount } from '@/components/total-amount';
import Link from 'next/link';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS, LINK_BUTTON_CLASS } from '@/components/surface';
import type { MapPayee } from './map-model';

/** How many Payees a strip names before the rest wait behind "All N". */
const SHOWN_COUNT = 24;

interface PayeeStripProps {
  label: string;
  payees: readonly MapPayee[];
  hrefOf: (payeeId: string) => string;
}

/** Payees with no area on the map, by name under it: money in, a net of zero, nothing at all. */
export function PayeeStrip({ label, payees, hrefOf }: PayeeStripProps) {
  const fmt = useFormatter();
  const [isWhole, setIsWhole] = useState(false);
  if (payees.length === 0) return null;
  const shown = isWhole ? payees : payees.slice(0, SHOWN_COUNT);
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className={GROUP_LABEL_CLASS}>{label}</h2>
      <ul className="flex flex-wrap items-center gap-2 text-sm">
        {shown.map(({ id, name, totalMinor }) => (
          <li key={id} className="min-w-0">
            <Link
              href={hrefOf(id)}
              scroll={false}
              prefetch={false}
              data-payee={id}
              className="touch-target flex min-h-8 items-center gap-2 rounded-md border border-rule px-2 py-1 hover:border-accent hover:bg-sunken"
            >
              <span className="truncate">{name}</span>
              <span className={totalMinor === null ? 'sr-only' : 'text-muted tabular-nums'}>
                <TotalAmount minor={totalMinor} fmt={fmt} />
              </span>
            </Link>
          </li>
        ))}
        {shown.length < payees.length && (
          <li>
            <button type="button" onClick={() => setIsWhole(true)} className={LINK_BUTTON_CLASS}>
              All {payees.length}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
