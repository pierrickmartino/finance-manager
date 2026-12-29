'use client';

import { InnerLink } from '@/components/inner-link';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { TotalAmount } from '@/components/total-amount';
import { TransactionAmount } from '@/components/transaction-amount';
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

/** A total's name and what was spent under it: positive, as the title says which way it went. */
function TotalLine({ total, currency }: { total: SpendingTotal; currency: string }) {
  const fmt = useFormatter();
  const { name, minor } = total;
  return (
    <span className="flex justify-between gap-3">
      <span className="truncate" title={name}>
        {name}
      </span>
      <span className="tabular-nums">
        <TotalAmount
          minor={minor === 0 ? 0 : -minor}
          currency={currency}
          hasCurrencyCode={false}
          fmt={fmt}
        />
      </span>
    </span>
  );
}

/** The largest totals, on a tile. */
export function SpendingRanking({ totals, currency }: SpendingProps) {
  if (totals.length === 0) return <NoSpending />;
  return (
    <ol className="flex flex-col gap-2.5 text-sm">
      {totals.map((total) => (
        <li key={total.key}>
          <TotalLine total={total} currency={currency} />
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
                <TotalLine total={total} currency={currency} />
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
              <InnerLink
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
              </InnerLink>
              <span className="shrink-0 font-medium">
                <TransactionAmount
                  minor={line.amountMinor}
                  currency={currency}
                  fmt={fmt}
                  hasCurrencyCode={false}
                />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
