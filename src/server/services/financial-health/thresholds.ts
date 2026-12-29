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
  /** FH-007: a largest Income Category above it. */
  incomeCategoryShare: 0.8,
  /** FH-008: a share of profitable months under it. */
  profitableMonths: 0.5,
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
  'FH-007': NEUTRAL_SEVERITY,
  'FH-008': 3,
  /** The only positive rule: it is ranked against no other. */
  'FH-012': 1,
} as const;
