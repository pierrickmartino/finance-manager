import type { BadgeTone } from '@/components/surface';

/*
 * PROTOTYPE, throwaway. Question: what should /recurring-payments look like with more expressive
 * motion and structure? Three variants on the existing route, switchable with `?variant=`:
 * A Horizon (time), B Mosaic (size), C What-if (decision). No `variant` shows the current page.
 * Dismiss and Restore are stubs held in memory: nothing is written.
 */

export interface ProtoCharge {
  key: string;
  date: string;
  dateText: string;
  amountMinor: number;
  text: string;
}

/** A Recurring payment with its words already written on the server. */
export interface ProtoPayment {
  key: string;
  name: string;
  logoUrl: string | null;
  href: string;
  cadence: string;
  perYear: number;
  state: 'active' | 'missed' | 'not_yet_imported' | 'ended';
  badges: { label: string; tone: BadgeTone }[];
  lastText: string;
  working: string;
  /** In CHF minor units; null when there is no FX rate yet. */
  yearlyMinor: number | null;
  nextDate: string;
  whenText: string;
  charges: ProtoCharge[];
  /** Expected dates up to a year from today; one before today is overdue. */
  expected: string[];
  isDismissed: boolean;
}

export interface VariantProps {
  today: string;
  /** Neither Ended nor dismissed. */
  live: ProtoPayment[];
  ended: ProtoPayment[];
  dismissed: ProtoPayment[];
  onDismiss: (key: string) => void;
  onRestore: (key: string) => void;
}

const DAY_MS = 86_400_000;

export const dayNumber = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
export const isoOfDay = (day: number): string =>
  new Date(Math.round(day) * DAY_MS).toISOString().slice(0, 10);

export const sumYearly = (payments: readonly ProtoPayment[]): number =>
  payments.reduce((sum, payment) => sum + (payment.yearlyMinor ?? 0), 0);

export const SPRING = { type: 'spring', stiffness: 260, damping: 30 } as const;
