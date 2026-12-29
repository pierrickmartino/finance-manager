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
  /** The largest first. */
  increases: readonly CategoryChange[];
  /** The largest fall first. */
  decreases: readonly CategoryChange[];
}
