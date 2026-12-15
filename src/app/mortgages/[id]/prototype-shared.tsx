/**
 * PROTOTYPE, throwaway: what the Mortgage page's redesign variants share (the data they get and
 * links that keep the variant). Question: what should the Mortgage page look like?
 * Plan: three variants of /mortgages/[id], switchable via `?variant=`, beside the current page.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import type {
  MortgagePeriod,
  MortgageSummary,
  PledgeCandidate,
  TrancheCandidate,
} from '@/server/services/mortgages';
import {
  MORTGAGES_PATH,
  mortgageDrillHref,
  mortgagePeriodHref,
  type MortgageDrillRef,
} from '../view';
import { MortgagePeriodControl } from './mortgage-period-control';

export interface PrototypeData {
  summary: MortgageSummary;
  period: MortgagePeriod;
  trancheCandidates: readonly TrancheCandidate[];
  pledgeCandidates: readonly PledgeCandidate[];
  fmt: Formatter;
  preset: PeriodPreset;
  today: string;
  variant: string;
  params: Readonly<Record<string, string | string[] | undefined>>;
}

/** This page with the variant and Period kept, and `extra` set. */
export function protoHref(data: PrototypeData, extra: Record<string, string>): string {
  const base = mortgagePeriodHref(data.summary.id, data.preset);
  const url = new URL(base, 'http://x');
  url.searchParams.set('variant', data.variant);
  for (const [key, value] of Object.entries(extra)) url.searchParams.set(key, value);
  return `${url.pathname}?${url.searchParams.toString()}`;
}

export const drillHref = (data: PrototypeData, ref: Omit<MortgageDrillRef, 'period'>): string =>
  mortgageDrillHref(data.summary.id, { period: data.preset, ...ref });

export const param = (data: PrototypeData, key: string): string | undefined => {
  const value = data.params[key];
  return typeof value === 'string' ? value : undefined;
};

/** The page's header, as the current page has it, with room for something under the title. */
export function ProtoHeader({ data, children }: { data: PrototypeData; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
      <div className="flex flex-col gap-1">
        <Link href={MORTGAGES_PATH} className="text-sm text-muted hover:underline">
          ← Mortgages
        </Link>
        <h1 className={PAGE_TITLE_CLASS}>{data.summary.name}</h1>
        {children}
      </div>
      <MortgagePeriodControl
        key={data.preset}
        mortgageId={data.summary.id}
        period={data.preset}
        today={data.today}
      />
    </header>
  );
}

const DAY_MS = 86_400_000;
export const dayOf = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

/** Sums CHF amounts; null when any is unknown. */
export const sumChf = (amounts: readonly (number | null)[]): number | null =>
  amounts.some((amount) => amount === null)
    ? null
    : amounts.reduce<number>((total, amount) => total + (amount ?? 0), 0);
