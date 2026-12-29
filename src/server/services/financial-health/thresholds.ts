import { CURRENT_VALUE_MONTHS } from '../attention/pension';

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

/** Data confidence of the indicators read from today's balances. */
export const BALANCE_CONFIDENCE = {
  /**
   * A Valuation, or a value of a Life policy or Pension asset, older than this many months: Partial.
   * It is Attention's own limit, one for the app, so a change made there changes the version too.
   */
  maxValueMonths: CURRENT_VALUE_MONTHS,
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
  /** The Categories FH-014 names, at most. */
  namedIncreases: 3,
} as const;

/**
 * When each Financial insight's rule fires (`insight-rules.ts`): shares of 1, a percentage point
 * being 0.01.
 */
export const RULE_THRESHOLDS = {
  /** The Period's days, for a rule that reads the Period: a shorter one is not checked. */
  minPeriodDays: 90,
  /** FH-002: a Profit rate from zero to under it. */
  lowProfitRate: 0.05,
  /** FH-003: a fall in the Profit rate of this or more, in percentage points. */
  profitRateFall: 0.03,
  /** FH-012: a rise in the Profit rate of this or more, in percentage points. */
  profitRateRise: 0.01,
  /** FH-004: a fall in Income of this or more. */
  incomeFall: 0.15,
  /** FH-005: a rise in Expense of this or more. */
  expenseRise: 0.15,
  /** FH-006: a Liquid asset coverage under it, in months. */
  lowCoverageMonths: 3,
  /** FH-007: a largest Income Category above it. */
  incomeCategoryShare: 0.8,
  /** FH-008: a share of profitable months under it. */
  profitableMonths: 0.5,
  /** FH-009: a Rate headroom under it, so that one more point costs more than the Profit. */
  rateHeadroom: 0.01,
  /** FH-011: Other balance changes above it, either way, as a share of opening Net worth. */
  otherBalanceChanges: 0.05,
  /** FH-013: a Liquid asset coverage above it, in months. */
  highCoverageMonths: 12,
  /** FH-014: a Category's Expense rising by more than both, over 12 months, in centimes. */
  categoryRise: 0.2,
  categoryRiseMinor: 100_000,
} as const;

/** The one severity every neutral rule has. */
const NEUTRAL_SEVERITY = 1;

/** How much each rule matters among those of its assessment, 1 the most. */
export const INSIGHT_SEVERITY = {
  'FH-001': 1,
  'FH-002': 3,
  'FH-003': 2,
  'FH-004': 2,
  'FH-005': 2,
  'FH-006': 1,
  'FH-007': NEUTRAL_SEVERITY,
  'FH-008': 3,
  'FH-009': 1,
  'FH-010': NEUTRAL_SEVERITY,
  'FH-011': NEUTRAL_SEVERITY,
  /** The only positive rule: it is ranked against no other. */
  'FH-012': 1,
  'FH-013': NEUTRAL_SEVERITY,
  'FH-014': NEUTRAL_SEVERITY,
} as const;
