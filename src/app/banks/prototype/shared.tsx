'use client';

/* PROTOTYPE, throwaway: what the three variants of /banks read. Each owns its layout. */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { ACCOUNT_KIND_LABELS, type AccountKind } from '@/lib/accounts/kinds';
import { accountHref, addAccountHref } from '@/lib/accounts/links';
import { banksHref } from '../view';

export interface ProtoAccount {
  id: string;
  name: string;
  kind: AccountKind;
  currency: string;
  iban: string | null;
  isArchived: boolean;
  balanceMinor: number;
  /** Null without an FX rate. */
  chfMinor: number | null;
}

export interface ProtoBank {
  id: string;
  name: string;
  website: string | null;
  logo: string | null;
  activeCount: number;
  chfMinor: number;
  missingRates: number;
  byCurrency: { currency: string; amountMinor: number }[];
  accounts: ProtoAccount[];
  /** CHF total at each of `dates`. */
  history: number[];
}

/** Transfers from one Bank to another (or within one), by month, in CHF. */
export interface ProtoFlow {
  key: string;
  from: string;
  to: string;
  byMonth: number[];
  countByMonth: number[];
}

export interface VariantProps {
  banks: ProtoBank[];
  flows: ProtoFlow[];
  /** Thirteen days: twelve month ends, then today. */
  dates: string[];
  /** The twelve months the flows cover, `YYYY-MM`. */
  months: string[];
}

export const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
export const STILL = { duration: 0 } as const;

export const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

/** The active Accounts with a CHF value, the ones a total counts. */
export const counted = (bank: ProtoBank) =>
  bank.accounts.filter((a) => !a.isArchived && a.chfMinor !== null && a.chfMinor !== 0);

/** The picked Bank, held here and mirrored in `?bank=` without a server round trip. */
export function usePicked(): [string | null, (id: string | null) => void] {
  const search = useSearchParams();
  const [picked, setPicked] = useState<string | null>(search.get('bank'));
  const pick = (id: string | null) => {
    setPicked(id);
    const params = new URLSearchParams(window.location.search);
    if (id) params.set('bank', id);
    else params.delete('bank');
    window.history.replaceState(null, '', `?${params}`);
  };
  return [picked, pick];
}

interface AccountRowsProps {
  bank: ProtoBank;
  pointed?: string | null;
  onPoint?: (id: string | null) => void;
}

/** A Bank's Accounts: name, kind, balance in its own Currency, and in CHF when that differs. */
export function AccountRows({ bank, pointed, onPoint }: AccountRowsProps) {
  const fmt = useFormatter();
  if (bank.accounts.length === 0) {
    return (
      <p className="text-sm text-muted">
        No Accounts at this Bank yet.{' '}
        <Link href={addAccountHref()} className="underline">
          Add an Account
        </Link>
      </p>
    );
  }
  return (
    <ul className="divide-y divide-rule text-sm">
      {bank.accounts.map((account) => (
        <li key={account.id}>
          <Link
            href={accountHref(account.id)}
            onPointerEnter={() => onPoint?.(account.id)}
            onPointerLeave={() => onPoint?.(null)}
            className={`-mx-2 flex items-baseline justify-between gap-3 rounded-md px-2 py-2 hover:bg-sunken ${
              pointed === account.id ? 'bg-sunken' : ''
            } ${account.isArchived ? 'text-muted' : ''}`}
          >
            <span className="min-w-0">
              <span className="block truncate">{account.name}</span>
              <span className="block truncate text-xs text-muted">
                {ACCOUNT_KIND_LABELS[account.kind]}
                {account.isArchived && ' · archived'}
              </span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              {fmt.amount(account.balanceMinor, { currency: account.currency })}
              {account.currency !== 'CHF' && (
                <span className="block text-xs text-muted">
                  {account.chfMinor === null
                    ? 'No FX rate'
                    : fmt.amount(account.chfMinor, { currency: 'CHF' })}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** What today's detail pane also says: the FX warning, the website and where it is edited. */
export function BankNotes({ bank }: { bank: ProtoBank }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      {bank.missingRates > 0 && (
        <span className="text-warning">
          {bank.missingRates} Account{bank.missingRates === 1 ? '' : 's'} without an FX rate left
          out
        </span>
      )}
      <span>{bank.website ?? 'No website'}</span>
      <Link href={banksHref(bank.id)} className="underline hover:text-ink">
        Edit website
      </Link>
    </div>
  );
}
