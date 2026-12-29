import type { DataConfidence } from './indicator';

/**
 * What Financial health's Spending structure draws: the Categories whose Expense rose and fell most
 * against the Comparison period. Amounts are CHF minor units, spending positive and net of refunds;
 * every one is worked out in the service.
 */
export interface CategoryChange {
  /** The Category's id. */
  key: string;
  /** With its Category group: "Living › Rent". */
  label: string;
  /** Over the Comparison period and over the Period; 0 with nothing booked. */
  earlier: number;
  now: number;
  /** `now` less `earlier`, never zero. */
  amount: number;
  /** As a share of `earlier`; null where a % says nothing. */
  percent: number | null;
  /** The Category's Transactions of both stretches. */
  href: string;
}

export interface CategoryChanges {
  /** What they are compared with: "vs 1–22 Oct"; null when they are not. */
  label: string | null;
  /** Why they are not compared; null when they are. */
  note: string | null;
  /** Over both stretches. */
  confidence: DataConfidence;
  /** The largest first. */
  increases: readonly CategoryChange[];
  /** The largest fall first. */
  decreases: readonly CategoryChange[];
}

/**
 * The Categories whose Expense rose over the last 12 months against the 12 before, whatever the
 * Period: what the rule on a Category's increase reads.
 */
export interface YearlyCategoryIncreases {
  /** What they are compared with: "vs 21 May 2023 – 20 May 2024". */
  label: string;
  /** Why they are not compared; null when they are. */
  note: string | null;
  /** Every one that rose, the largest rise first. */
  increases: readonly CategoryChange[];
  /** Over both stretches. */
  confidence: DataConfidence;
}
