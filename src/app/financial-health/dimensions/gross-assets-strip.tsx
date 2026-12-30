'use client';

import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { TotalAmount } from '@/components/total-amount';
import type { GrossAssets, GrossAssetsPart } from '@/lib/financial-health/wealth';

/** Each side's ramp step, its own whatever the others come to. */
const TONES: Record<GrossAssetsPart['id'], string> = {
  liquidAssets: 'bg-ramp-1',
  locked: 'bg-ramp-3',
  realEstate: 'bg-ramp-5',
};

/**
 * Wealth accumulation's gross assets: one bar cut by side, then each side with its amount and its
 * share. With a negative side there is no bar and no share, as neither would mean anything.
 */
export function GrossAssetsStrip({ assets }: { assets: GrossAssets }): ReactElement {
  const fmt = useFormatter();
  const { total, parts, nettedNote } = assets;
  const hasShares = parts.every(({ share }) => share !== null);
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className={GROUP_LABEL_CLASS}>Where gross assets sit</figcaption>
      {hasShares && (
        <div aria-hidden className="flex h-3 gap-px overflow-hidden rounded-full">
          {parts.map(({ id, share }) => (
            <span key={id} className={TONES[id]} style={{ width: `${share! * 100}%` }} />
          ))}
        </div>
      )}
      <ul aria-label="Where gross assets sit" className="flex flex-col">
        {parts.map(({ id, label, amount, share, href }) => (
          <li key={id} className="flex items-center gap-2 py-2 text-sm">
            {hasShares && (
              <span aria-hidden className={`h-4 w-1 shrink-0 rounded-full ${TONES[id]}`} />
            )}
            <span className="min-w-0 flex-1">{label}</span>
            <span className="whitespace-nowrap tabular-nums">
              <FigureLink href={href}>
                <TotalAmount minor={amount} fmt={fmt} />
              </FigureLink>
            </span>
            {share !== null && (
              <span className="w-14 text-right text-muted tabular-nums">{fmt.percent(share)}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between gap-3 border-t border-rule pt-2 text-sm font-medium">
        <span className="flex-1">Gross assets</span>
        <span className="whitespace-nowrap tabular-nums">
          <TotalAmount minor={total} fmt={fmt} />
        </span>
        {hasShares && <span aria-hidden className="w-14" />}
      </p>
      {nettedNote && <p className="text-xs text-muted">{nettedNote}</p>}
      {parts.some(({ amount }) => amount < 0) && (
        <p className="text-xs text-muted">
          Amounts only: one of them is negative, so shares would mislead.
        </p>
      )}
    </figure>
  );
}
