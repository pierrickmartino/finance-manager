'use client';

import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { useFormatter } from '@/components/formatter-provider';

/** What Analytics' Cards share when they draw amounts: minor units, shown in CHF. */

/** Amounts in minor units, shown as whole CHF. */
export function useMoney(): (minor: number) => string {
  const fmt = useFormatter();
  return (minor) => fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });
}

/** "Oct 2026" → "Oct", "Q1 2025" → "Q1": axis labels keep only their first word. */
export const shortLabel = (label: string): string => label.split(' ')[0] ?? label;
