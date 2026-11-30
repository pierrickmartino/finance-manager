'use client';

/**
 * PROTOTYPE, throwaway: three variants of Analytics' Account balances in CHF on the real
 * `/analytics` route, switchable via `?variant=A|B|C` (or ← →). Question: with no subtitles,
 * amounts per Bank and a total row at the foot, what is the most compact, most telling display?
 *   A. Ledger: one dense line per Bank, its share as a fill behind the line.
 *   B. Strip: one stacked bar of every Bank, then a key with each amount; Accounts as dots.
 *   C. Mosaic: a tile per Bank sized by its share, the Account count as a bubble on its logo.
 */

import Link from 'next/link';
import { BankLogo } from '@/components/bank-logo';
import { CARD_TILE_CLASS } from '@/components/surface';
import { useMoney } from './card/marks';

export interface PrototypeBank {
  id: string;
  name: string;
  /** CHF minor units; null with no FX rate. */
  amount: number | null;
  href: string;
  logoUrl: string | null;
  accountCount: number;
}

export interface PrototypeBalances {
  banks: PrototypeBank[];
  total: number | null;
  totalHref: string;
  unconvertedCount: number;
}

export const PROTOTYPE_VARIANTS = [
  { key: 'A', name: 'Ledger' },
  { key: 'B', name: 'Strip' },
  { key: 'C', name: 'Mosaic' },
] as const;

/** The ramp steps a Bank takes in order (the rest share the last). */
const RAMP = ['bg-ramp-1', 'bg-ramp-2', 'bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5'] as const;
const rampOf = (index: number) => RAMP[Math.min(index, RAMP.length - 1)]!;

const accounts = (count: number) => `${count} Account${count === 1 ? '' : 's'}`;

/** Each Bank, largest first, with its share of the whole by magnitude. */
function withShares(banks: readonly PrototypeBank[]) {
  const whole = banks.reduce((sum, bank) => sum + Math.abs(bank.amount ?? 0), 0);
  return [...banks]
    .sort((a, b) => Math.abs(b.amount ?? 0) - Math.abs(a.amount ?? 0))
    .map((bank) => ({ ...bank, share: whole === 0 ? 0 : Math.abs(bank.amount ?? 0) / whole }));
}

function Frame({ data, children }: { data: PrototypeBalances; children: React.ReactNode }) {
  return (
    <section
      aria-labelledby="card-prototype-balances"
      className={`${CARD_TILE_CLASS} flex min-w-0 flex-col gap-3`}
    >
      <h2 id="card-prototype-balances" className="font-medium">
        Account balances in CHF
      </h2>
      {data.unconvertedCount > 0 && (
        <p className="text-sm text-warning">{data.unconvertedCount} left out: no FX rate yet.</p>
      )}
      {children}
    </section>
  );
}

/** The foot every variant shares: the total, and how many Accounts it adds up. */
function TotalRow({ data, className = '' }: { data: PrototypeBalances; className?: string }) {
  const money = useMoney();
  const count = data.banks.reduce((sum, bank) => sum + bank.accountCount, 0);
  return (
    <Link
      href={data.totalHref}
      className={`flex items-baseline justify-between gap-3 border-t border-rule-strong pt-2 font-semibold hover:underline ${className}`}
    >
      <span>
        Total <span className="text-xs font-normal text-muted">· {accounts(count)}</span>
      </span>
      <span className="tabular-nums">{data.total === null ? '—' : money(data.total)}</span>
    </Link>
  );
}

/** A. One dense line per Bank: logo, name, count, amount; its share a fill behind the line. */
function Ledger({ data }: { data: PrototypeBalances }) {
  const money = useMoney();
  return (
    <Frame data={data}>
      <ul className="flex flex-col">
        {withShares(data.banks).map((bank) => (
          <li key={bank.id}>
            <Link
              href={bank.href}
              aria-label={`${bank.name}, ${accounts(bank.accountCount)}: ${bank.amount === null ? 'no FX rate' : money(bank.amount)}, ${Math.round(bank.share * 100)}%`}
              className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-sunken"
            >
              <span
                aria-hidden
                className={`absolute inset-y-1 left-0 rounded-md ${(bank.amount ?? 0) < 0 ? 'bg-negative/20' : 'bg-ramp-3/20'}`}
                style={{ width: `${bank.share * 100}%` }}
              />
              <span className="relative">
                <BankLogo name={bank.name} logoUrl={bank.logoUrl} />
              </span>
              <span className="relative flex min-w-0 items-baseline gap-2">
                <span className="truncate font-medium">{bank.name}</span>
                <span className="shrink-0 text-xs text-muted tabular-nums">
                  ×{bank.accountCount}
                </span>
              </span>
              <span
                className={`relative tabular-nums ${(bank.amount ?? 0) < 0 ? 'text-negative' : ''}`}
              >
                {bank.amount === null ? '—' : money(bank.amount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <TotalRow data={data} className="px-2" />
    </Frame>
  );
}

/** One dot per Account, up to five, then "+n". */
function AccountDots({ count }: { count: number }) {
  const shown = Math.min(count, 5);
  return (
    <span className="flex shrink-0 items-center gap-0.5" title={accounts(count)}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} aria-hidden className="size-1.5 rounded-full bg-ink-soft" />
      ))}
      {count > shown && (
        <span className="ml-0.5 text-[10px] text-muted tabular-nums">+{count - shown}</span>
      )}
      <span className="sr-only">{accounts(count)}</span>
    </span>
  );
}

/** B. Every Bank in one stacked bar, then a key: swatch, logo, name, Account dots, amount. */
function Strip({ data }: { data: PrototypeBalances }) {
  const money = useMoney();
  const banks = withShares(data.banks);
  return (
    <Frame data={data}>
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {banks.map((bank, i) => (
          <span
            key={bank.id}
            className={(bank.amount ?? 0) < 0 ? 'bg-negative/60' : rampOf(i)}
            style={{ width: `${bank.share * 100}%` }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-x-4 @md:grid-cols-2">
        {banks.map((bank, i) => (
          <li key={bank.id}>
            <Link
              href={bank.href}
              className="flex items-center gap-2 rounded-md py-1 text-sm hover:bg-sunken"
            >
              <span
                aria-hidden
                className={`h-6 w-1 shrink-0 rounded-full ${(bank.amount ?? 0) < 0 ? 'bg-negative/60' : rampOf(i)}`}
              />
              <BankLogo name={bank.name} logoUrl={bank.logoUrl} />
              <span className="min-w-0 flex-1 truncate">{bank.name}</span>
              <AccountDots count={bank.accountCount} />
              <span className="shrink-0 text-right whitespace-nowrap tabular-nums">
                {bank.amount === null ? '—' : money(bank.amount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <TotalRow data={data} />
    </Frame>
  );
}

/** C. A tile per Bank, grown by its share; the Account count is a bubble on its logo. */
function Mosaic({ data }: { data: PrototypeBalances }) {
  const money = useMoney();
  return (
    <Frame data={data}>
      <ul className="flex flex-wrap gap-1.5">
        {withShares(data.banks).map((bank, i) => (
          <li
            key={bank.id}
            className="flex min-w-28 grow"
            // Its width follows its share; the small ones wrap onto rows of their own.
            style={{ flexBasis: `calc(${(bank.share * 100).toFixed(1)}% - 0.375rem)` }}
          >
            <Link
              href={bank.href}
              aria-label={`${bank.name}, ${accounts(bank.accountCount)}: ${bank.amount === null ? 'no FX rate' : money(bank.amount)}`}
              className="relative flex w-full flex-col justify-between gap-3 overflow-hidden rounded-xl bg-ink/[0.04] p-2.5 ring-1 ring-rule hover:ring-1 hover:ring-rule-strong"
            >
              <span
                aria-hidden
                className={`absolute inset-x-0 bottom-0 h-1 ${(bank.amount ?? 0) < 0 ? 'bg-negative/60' : rampOf(i)}`}
              />
              <span className="flex items-center gap-2">
                <span className="relative">
                  <BankLogo name={bank.name} logoUrl={bank.logoUrl} />
                  <span
                    aria-hidden
                    className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-paper ring-2 ring-surface tabular-nums"
                  >
                    {bank.accountCount}
                  </span>
                </span>
                <span className="min-w-0 truncate text-sm font-medium">{bank.name}</span>
              </span>
              <span
                className={`font-display text-lg tracking-tight tabular-nums ${(bank.amount ?? 0) < 0 ? 'text-negative' : ''}`}
              >
                {bank.amount === null ? '—' : money(bank.amount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <TotalRow data={data} />
    </Frame>
  );
}

export function AccountBalancesPrototype({
  data,
  variant,
}: {
  data: PrototypeBalances;
  variant: string;
}) {
  if (variant === 'B') return <Strip data={data} />;
  if (variant === 'C') return <Mosaic data={data} />;
  return <Ledger data={data} />;
}
