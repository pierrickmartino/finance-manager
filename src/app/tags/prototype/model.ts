/**
 * PROTOTYPE, throwaway. Question: what should /tags look like led by motion and one strong idea
 * instead of master / detail? Three variants on the existing /tags route, switchable via
 * `?variant=` and a floating bar, in development only. Read-only: edits stay on today's page.
 *
 * - A "Timeline": every Tag a lane on one time axis; scrub it to read a month across all Tags.
 * - B "Reel": a drum of Tag names; the one in focus drives one readout that morphs.
 * - C "Compare": Tags fly from a pool into columns, their Categories lined up.
 */
export const VARIANTS = [
  { key: 'current', name: 'Today' },
  { key: 'A', name: 'Timeline' },
  { key: 'B', name: 'Reel' },
  { key: 'C', name: 'Compare' },
] as const;
export type VariantKey = 'A' | 'B' | 'C';

export const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;

export interface ProtoMonth {
  /** `YYYY-MM`. */
  key: string;
  netMinor: number;
  href: string;
}

export interface ProtoCategory {
  id: string;
  label: string;
  totalMinor: number;
  href: string;
}

export interface ProtoTransaction {
  id: string;
  date: string;
  description: string;
  account: string;
  amountMinor: number;
  currency: string;
}

export interface ProtoTag {
  id: string;
  name: string;
  /** Null when nothing is counted in the Period. */
  totalMinor: number | null;
  outMinor: number;
  inMinor: number;
  count: number;
  /** Of all time. */
  dates: { firstDate: string; lastDate: string } | null;
  /** Transfer sides and unconverted amounts the total leaves out. */
  leftOutCount: number;
  /** Only the months with a counted amount, oldest first. */
  months: ProtoMonth[];
  categories: ProtoCategory[];
  recent: ProtoTransaction[];
  totalHref: string;
  transactionsHref: string;
  /** Today's page, for rename, merge and delete. */
  editHref: string;
}

export interface VariantProps {
  tags: ProtoTag[];
  periodLabel: string;
  isAllTime: boolean;
}

/** Largest money out first. */
export const bySpend = (a: ProtoTag, b: ProtoTag): number =>
  (a.totalMinor ?? 0) - (b.totalMinor ?? 0);

export const matches = (tag: ProtoTag, query: string): boolean =>
  tag.name.toLowerCase().includes(query.trim().toLowerCase());
