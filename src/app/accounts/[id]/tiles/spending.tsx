'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { accountHref, type AccountTile, type LedgerList } from '@/lib/accounts/links';
import { ShareBar } from './charts';
import type { SpendingTotal } from './spending-totals';

interface SpendingProps {
  totals: readonly SpendingTotal[];
  currency: string;
}

/** Each total against the largest; 0 when refunds outweigh it. */
const shareOf = (total: SpendingTotal, totals: readonly SpendingTotal[]): number => {
  const most = totals[0]?.minor ?? 0;
  return most < 0 ? total.minor / most : 0;
};

function NoSpending() {
  return <p className="text-sm text-muted">No spending in this Period.</p>;
}

function TotalLine({ name, amount }: { name: string; amount: string }) {
  return (
    <span className="flex justify-between gap-3">
      <span className="truncate" title={name}>
        {name}
      </span>
      <span className="tabular-nums">{amount}</span>
    </span>
  );
}

/** The largest totals, on a tile. */
export function SpendingRanking({ totals, currency }: SpendingProps) {
  const fmt = useFormatter();
  if (totals.length === 0) return <NoSpending />;
  return (
    <ol className="flex flex-col gap-2.5 text-sm">
      {totals.map((total) => (
        <li key={total.key}>
          <TotalLine
            name={total.name}
            amount={fmt.amount(total.minor, { currency, hasCurrencyCode: false })}
          />
          <ShareBar share={shareOf(total, totals)} />
        </li>
      ))}
    </ol>
  );
}

interface SpendingDetailProps extends SpendingProps {
  /** The Ledger the lines are of, and the tile they are read in: a line opens over it. */
  list: LedgerList;
  tile: AccountTile;
}

/** Every total, and the lines behind the chosen one (the largest at first). */
export function SpendingDetail({ totals, currency, list, tile }: SpendingDetailProps) {
  const fmt = useFormatter();
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const chosen = totals.find(({ key }) => key === chosenKey) ?? totals[0];
  if (!chosen) return <NoSpending />;
  const amount = (minor: number) => fmt.amount(minor, { currency, hasCurrencyCode: false });
  return (
    <div className="grid items-start gap-6 md:grid-cols-[2fr_3fr]">
      <ol className="flex flex-col gap-1 text-sm">
        {totals.map((total) => {
          const isChosen = total === chosen;
          return (
            <li key={total.key}>
              <button
                type="button"
                aria-pressed={isChosen}
                onClick={() => setChosenKey(total.key)}
                className={`block w-full rounded-md px-2 py-1.5 text-left pointer-coarse:py-2.5 ${isChosen ? 'bg-accent-tint' : 'hover:bg-sunken'}`}
              >
                <TotalLine name={total.name} amount={amount(total.minor)} />
                <ShareBar share={shareOf(total, totals)} isChosen={isChosen} />
              </button>
            </li>
          );
        })}
      </ol>
      <section aria-label={chosen.name}>
        <h3 className="font-medium">
          {chosen.name}{' '}
          <span className="text-sm font-normal text-muted">
            {chosen.lines.length === 1 ? '1 line' : `${chosen.lines.length} lines`}, amounts in{' '}
            {currency}
          </span>
        </h3>
        <ul className="mt-1 divide-y divide-rule text-sm">
          {chosen.lines.map((line, index) => (
            <li
              key={`${line.transactionId}-${index}`}
              className="relative flex items-baseline gap-4 py-2 hover:bg-sunken pointer-coarse:py-3"
            >
              <span className="shrink-0 text-muted tabular-nums">{fmt.date(line.date)}</span>
              <Link
                href={accountHref(list.accountId, {
                  period: list.preset,
                  selected: line.transactionId,
                  tile,
                })}
                scroll={false}
                data-transaction-row={line.transactionId}
                title={line.name}
                className="min-w-0 flex-1 truncate font-medium after:absolute after:inset-0"
              >
                {line.name || '(no description)'}
              </Link>
              <span
                className={`shrink-0 font-medium tabular-nums ${line.amountMinor > 0 ? 'text-positive' : ''}`}
              >
                {amount(line.amountMinor)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
