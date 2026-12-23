'use client';

/* PROTOTYPE, throwaway: what the three variants of /payees read. Each owns its layout. */
import { motion } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { usePeriodPending } from '@/app/analytics/period-pending';
import { RecentRow } from '@/app/transactions/recent-row';
import { useFormatter } from '@/components/formatter-provider';
import { PeriodSegments } from '@/components/period-segments';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { PayeeTotalInterval } from '@/server/services/payees/totals';
import type { TransactionListItem } from '@/server/services/transactions';
import { DEFAULT_PAYEES_PERIOD } from '../location';
import { payeeTransactionsHref } from '../payee-links';
import { readRecent } from './actions';

export interface ProtoPayee {
  id: string;
  name: string;
  website: string | null;
  /** Net over the Period; null with nothing in it. */
  totalMinor: number | null;
  count: number;
  /** Transactions of all time. */
  allTimeCount: number;
  intervals: PayeeTotalInterval[];
}

export interface VariantProps {
  payees: ProtoPayee[];
  periodLabel: string;
}

export const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
export const STILL = { duration: 0 } as const;

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const matches = (payee: ProtoPayee, query: string) =>
  fold(payee.name).includes(fold(query.trim()));

/** Money out as a positive number; 0 for money in or nothing. */
export const outOf = (payee: ProtoPayee) => Math.max(0, -(payee.totalMinor ?? 0));

/** The picked Payee, held here and mirrored in `?payee=` without a server round trip. */
export function usePicked(): [string | null, (id: string | null) => void] {
  const search = useSearchParams();
  const [picked, setPicked] = useState<string | null>(search.get('payee'));
  const pick = (id: string | null) => {
    setPicked(id);
    const params = new URLSearchParams(window.location.search);
    if (id) params.set('payee', id);
    else params.delete('payee');
    window.history.replaceState(null, '', `?${params}`);
  };
  return [picked, pick];
}

/** The Period control, keeping `?variant=` and the picked Payee. */
export function ProtoPeriodControl({ period, today }: { period: PeriodPreset; today: string }) {
  const pending = usePeriodPending();
  const search = useSearchParams();
  const kept = [...search.entries()].filter(([key]) => key !== 'period');
  return (
    <PeriodSegments
      action="/payees"
      label="Payees Period"
      preset={period}
      today={today}
      href={(preset) => {
        const params = new URLSearchParams(kept);
        if (preset !== DEFAULT_PAYEES_PERIOD) params.set('period', preset);
        return `/payees?${params}`;
      }}
      onNavigate={pending?.go}
      pendingPreset={pending?.pendingPreset}
    >
      {kept.map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
    </PeriodSegments>
  );
}

/** Long enough that spinning past a Payee doesn't read it. */
const READ_DELAY_MS = 220;

function useRecent(id: string): TransactionListItem[] | null {
  const [read, setRead] = useState<{ id: string; recent: TransactionListItem[] } | null>(null);
  useEffect(() => {
    let isStale = false;
    const timer = setTimeout(async () => {
      const recent = await readRecent(id);
      if (!isStale) setRead({ id, recent });
    }, READ_DELAY_MS);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [id]);
  return read?.id === id ? read.recent : null;
}

/** The latest Transactions, dealt in one after the other once read. */
export function Recent({ payee, limit = 6 }: { payee: ProtoPayee; limit?: number }) {
  const fmt = useFormatter();
  const recent = useRecent(payee.id);
  return (
    <div className="min-w-0">
      <h3 className={`px-4 pb-1 ${GROUP_LABEL_CLASS}`}>Recent Transactions</h3>
      <ul key={recent ? payee.id : 'reading'} className="min-h-24 divide-y divide-rule">
        {recent?.slice(0, limit).map((transaction, i) => (
          <motion.div
            key={transaction.id}
            role="presentation"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.035 }}
          >
            <RecentRow transaction={transaction} fmt={fmt} />
          </motion.div>
        ))}
        {recent?.length === 0 && <li className="px-4 py-3 text-sm text-muted">No Transactions.</li>}
      </ul>
      {payee.allTimeCount > 0 && (
        <Link
          href={payeeTransactionsHref(payee.id)}
          className="block px-4 pt-3 text-sm font-medium text-ink-soft hover:text-ink hover:underline"
        >
          All {payee.allTimeCount} Transactions →
        </Link>
      )}
    </div>
  );
}
