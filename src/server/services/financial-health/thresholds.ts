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
