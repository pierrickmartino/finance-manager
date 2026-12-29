/**
 * Every threshold and minimum Financial health judges by, in one place (ADR-0062): product
 * heuristics, not financial standards, and not editable in the app. Each part of the page keeps
 * its own in an object of its own here, compared with unrounded values.
 */

/** Goes up with any change to a value in this file. */
export const THRESHOLDS_VERSION = 1;

/** Data confidence of the indicators read from Transactions. */
export const FLOW_CONFIDENCE = {
  /** Unclassified money, in plus out, as a share of Income plus Expense: Partial above it. */
  maxUnclassifiedShare: 0.01,
} as const;

/** The complete calendar months Liquid asset coverage averages Expense over. */
export const LIQUID_ASSET_COVERAGE = {
  /** The last ones it reads; Partial with fewer. */
  months: 12,
  /** Unavailable under this many. */
  minMonths: 6,
} as const;

/** The figures worked out month by month over the Period. */
export const MONTHLY_FIGURES = {
  /** Unavailable with fewer complete calendar months in the Period. */
  minCompleteMonths: 3,
} as const;

/** How many Categories Spending structure tells. */
export const SPENDING_STRUCTURE = {
  /** Whose share of Expense says how concentrated it is. */
  largestCategories: 5,
  /** The increases drawn, and the decreases, at most. */
  changesEachWay: 5,
} as const;
