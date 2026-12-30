import type { MortgageRisk } from './debt';
import type { FinancialInsight, RuleNotChecked } from './insight';
import type { MonthlyAmount } from './monthly';
import type { CategoryChanges, YearlyCategoryIncreases } from './spending';
import type { GrossAssets, NetWorthBridge, OtherBalanceCauses } from './wealth';

/**
 * What Financial health returns (GLOSSARY: Financial health, Financial indicator; ADR-0062): the
 * contract its page and the Critique prompt read. Every figure is worked out in the service
 * (src/server/services/financial-health); whoever reads one only formats it.
 */

/** Financial health's six dimensions, in the page's order. */
export const HEALTH_DIMENSIONS = [
  { id: 'profitability', label: 'Profitability' },
  { id: 'liquidity', label: 'Liquidity and resilience' },
  { id: 'incomeStability', label: 'Income stability' },
  { id: 'spendingStructure', label: 'Spending structure' },
  { id: 'debt', label: 'Debt and financing' },
  { id: 'wealth', label: 'Wealth accumulation' },
] as const;

export type DimensionId = (typeof HEALTH_DIMENSIONS)[number]['id'];

/** What a number counts. */
export type NumberUnit = 'chf' | 'percent' | 'percentagePoints' | 'months' | 'count' | 'ratio';

/**
 * A number in its unit, never rounded: CHF in minor units (an average may hold a fraction), a
 * percentage or percentage points as a share (0.05 for 5% or 5 points), months, how many of
 * something there are, or a plain ratio.
 */
export interface NumberValue {
  unit: NumberUnit;
  amount: number;
}

/** What an indicator reads: a number, or a day (a Maturity date), `YYYY-MM-DD`. */
export type IndicatorValue = NumberValue | { unit: 'date'; date: string };

/**
 * The days an indicator reads, which it always names: the page's Period, one day, or a stretch of
 * its own, with its name: one that never follows the Period ("Last 12 complete months"), or the
 * complete months in it ("Over 3 complete months").
 */
export type IndicatorReference =
  | { kind: 'period'; from: string; to: string }
  | { kind: 'date'; date: string }
  | { kind: 'stretch'; label: string; from: string; to: string };

/** An indicator's change against its value over the Comparison period, or at an earlier date. */
export interface IndicatorChange extends NumberValue {
  /** A CHF change as a share of the earlier value; null where a % says nothing, or has no place. */
  percent: number | null;
  direction: 'up' | 'down' | 'flat';
  /** Whether it is good for this figure; null when neither good nor bad. */
  isGood: boolean | null;
  /** What it is compared with: "vs 1–22 Oct". */
  label: string;
  /** The Transactions of both stretches, or the Accounts then; null when nothing opens. */
  href: string | null;
  /** Data confidence of the change, over all it compares: the indicator's own is its value's. */
  confidence: DataConfidence;
}

/** Set by the Financial insight an indicator gives rise to; neutral otherwise. */
export type Assessment = 'positive' | 'neutral' | 'toWatch';

/** A way to somewhere else in the app, in words that say where. */
export interface HealthLink {
  label: string;
  href: string;
}

/** The kinds of holding a reason can be about. */
export type HoldingKind = 'Account' | 'Mortgage' | 'Real Estate' | 'Life policy' | 'Pension asset';

/**
 * What a reason about the household's data is about: one holding, or the FX rates. The same one casts
 * doubt on many figures, and is fixed once.
 */
export interface ReasonSubject {
  kind: HoldingKind | 'FX rates';
  /** Unique among its kind. */
  id: string;
  /** What `problem` is said of: "Everyday", "The FX rates". */
  name: string;
  /** What is wrong with it whatever the dates a figure reads: "has Gaps". */
  problem: string;
}

/** One reason a figure is Partial or Unavailable, with where it is fixed when there is a place. */
export interface ConfidenceReason {
  text: string;
  /** Set when it is about the data; a reason of the figure's own, such as no Income, has none. */
  about?: ReasonSubject;
  /** The figure the text ends on, when it has one (`reasonWords` writes both). */
  value?: IndicatorValue;
  link?: HealthLink;
}

/** GLOSSARY: Data confidence. An indicator is `unavailable` exactly when its value is null. */
export interface DataConfidence {
  level: 'complete' | 'partial' | 'unavailable';
  reasons: readonly ConfidenceReason[];
  /** Something small enough not to count against it, stated all the same. */
  note?: ConfidenceReason;
}

/**
 * What a figure is to the indicator it is worked out from. Stable, unlike its label: what the insight
 * rules find it by.
 */
export type CalculationInputId =
  | 'income'
  | 'expense'
  | 'profit'
  | 'capital'
  | 'unclassified'
  | 'netCashFlow'
  | 'fxEffect'
  | 'valuationEffect'
  | 'otherBalanceChanges'
  | 'netWorthChange'
  /** The flow itself, over the Comparison period. */
  | 'earlier'
  | 'overCompleteMonths'
  | 'completeMonths'
  | 'profitableMonths'
  | 'averageMonthlyExpense'
  | 'largestCategory'
  | `category:${string}`
  | 'liquidAssets'
  | 'locked'
  | 'realEstate'
  | 'debt'
  | 'largestAccount'
  | 'positiveBalances'
  | 'openingNetWorth'
  | 'closingNetWorth'
  | 'netWorth'
  | 'pensionAssets'
  | 'outstandingBalance'
  | 'securedBalance'
  | 'realEstateValue'
  | 'interestSensitivity';

/** One figure an indicator is worked out from; its value is null when that is unavailable. */
export interface CalculationInput {
  /** Unique among the indicator's. */
  id: CalculationInputId;
  label: string;
  value: IndicatorValue | null;
  /** Its Drill-down or its page, when it has one. */
  href?: string;
}

/** How an indicator is worked out, for the reader to check it. */
export interface Calculation {
  /** In words: "Profit ÷ Income". */
  formula: string;
  inputs: readonly CalculationInput[];
  /** What the figure leaves out or assumes, a sentence each. */
  limits: readonly string[];
}

/** GLOSSARY: Financial indicator. */
export interface FinancialIndicator {
  /** Stable, unique over the whole page: what the insight rules and tests name it by. */
  id: string;
  dimension: DimensionId;
  label: string;
  description: string;
  /** Null when unavailable, which is never zero: its confidence says why. */
  value: IndicatorValue | null;
  reference: IndicatorReference;
  /** Its value over the Comparison period, or at an earlier date; null when it is not compared. */
  earlier: IndicatorValue | null;
  change: IndicatorChange | null;
  /** Why there is no change, where the reader should be told; else null. */
  comparisonNote: string | null;
  assessment: Assessment;
  confidence: DataConfidence;
  calculation: Calculation;
  /** What its value opens: its Drill-down, or the page it is read from. */
  href: string | null;
  /** Other ways to its data, beside `href`. */
  links: readonly HealthLink[];
}

/**
 * What every dimension has: its indicators in order. With no indicator, and no Financial insight, it
 * is left out of the page.
 */
interface Dimension<Id extends DimensionId> {
  id: Id;
  label: string;
  indicators: readonly FinancialIndicator[];
}

export interface ProfitabilityDimension extends Dimension<'profitability'> {
  /** Profit in each calendar month of the Period, oldest first. */
  monthlyProfit: readonly MonthlyAmount[];
}

export type LiquidityDimension = Dimension<'liquidity'>;

export interface IncomeStabilityDimension extends Dimension<'incomeStability'> {
  /** Income in each month of the Period, the lowest and the highest marked. */
  monthlyIncome: readonly MonthlyAmount[];
  /** What Income is made of: Analytics' Income by Category over the Period. */
  incomeByCategoryHref: string;
}

export interface SpendingStructureDimension extends Dimension<'spendingStructure'> {
  /** The Categories that rose and fell most. */
  categoryChanges: CategoryChanges;
  /** The Categories that rose in a year, which a rule reads: the page draws the insight only. */
  yearlyCategoryIncreases: YearlyCategoryIncreases;
}

export interface DebtDimension extends Dimension<'debt'> {
  /** What a rise in the Mortgages' rates reaches; null with no Mortgage. */
  mortgageRisk: MortgageRisk | null;
}

export interface WealthDimension extends Dimension<'wealth'> {
  /** From opening to closing Net worth; null when it has no value. */
  netWorthBridge: NetWorthBridge | null;
  /** What Other balance changes are traced to; null when nothing is, and they come to zero. */
  otherBalanceCauses: OtherBalanceCauses | null;
  /** The gross assets, by side; null when nothing counts in them. */
  grossAssets: GrossAssets | null;
}

/** One dimension, with what it alone draws beside its indicators. */
export type HealthDimension =
  | ProfitabilityDimension
  | LiquidityDimension
  | IncomeStabilityDimension
  | SpendingStructureDimension
  | DebtDimension
  | WealthDimension;

/** The dimension of that identifier. */
export type DimensionOf<Id extends DimensionId> = Extract<HealthDimension, { id: Id }>;

/** Everything Financial health says over its Period. */
export interface FinancialHealth {
  /** All six, in the page's order. */
  dimensions: readonly HealthDimension[];
  /** Every Financial insight standing on its own, the most important first. */
  insights: readonly FinancialInsight[];
  /** The rules that could not be checked, by number. */
  notChecked: readonly RuleNotChecked[];
  /** The version of the thresholds its rules and Data confidence are read by. */
  thresholdsVersion: number;
}

/** One dimension by its identifier: all six are always there. */
export function dimensionOf<Id extends DimensionId>(
  { dimensions }: Pick<FinancialHealth, 'dimensions'>,
  id: Id,
): DimensionOf<Id> {
  const isAsked = (one: HealthDimension): one is DimensionOf<Id> => one.id === id;
  const found = dimensions.find(isAsked);
  if (!found) throw new Error(`Financial health has no "${id}" dimension`);
  return found;
}

/**
 * What casts doubt on an indicator's change and not on its value: its reasons less the value's own.
 * Null when nothing does.
 */
export function doubtsOfChange({
  confidence,
  change,
}: Pick<FinancialIndicator, 'confidence' | 'change'>): DataConfidence | null {
  if (change === null || change.confidence.level === 'complete') return null;
  const { level, reasons } = change.confidence;
  const own = confidence.reasons.map(({ text }) => text);
  const doubts = reasons.filter(({ text }) => !own.includes(text));
  return doubts.length === 0 ? null : { level, reasons: doubts };
}
