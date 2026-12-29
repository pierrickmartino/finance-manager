import type {
  Assessment,
  CalculationInput,
  CalculationInputId,
  ConfidenceReason,
  DebtDimension,
  FinancialIndicator,
  HealthLink,
  IndicatorValue,
  NumberValue,
  SpendingStructureDimension,
} from '@/lib/financial-health/indicator';
import type { FinancialInsight, HealthText } from '@/lib/financial-health/insight';
import type { CategoryChange } from '@/lib/financial-health/spending';
import { emptyWord, chf } from './figures';
import { isAbove, isAtLeast, isBelow } from './at-threshold';
import { RULE_THRESHOLDS, SPENDING_STRUCTURE, type INSIGHT_SEVERITY } from './thresholds';

/**
 * Financial health's rules, by number (spec 572): what each reads, when it fires and what it then
 * says. A rule reads what the dimensions worked out, never the database, and its words state figures
 * without advising. `insights.ts` runs them; thresholds and severities are in `thresholds.ts`.
 */

/** An indicator by its identifier. */
export type ReadIndicator = (id: string) => FinancialIndicator;

/** What the dimensions work out beside their indicators, for the rules that state it. */
export type BesideIndicators = Pick<DebtDimension, 'mortgageRisk'> &
  Pick<SpendingStructureDimension, 'yearlyCategoryIncreases'>;

/** What a rule's insight stands on, or why it can't be checked. */
export type Basis =
  | { reason: ConfidenceReason }
  | ({ reason: null } & Pick<
      FinancialInsight,
      'dimension' | 'confidence' | 'indicatorIds' | 'assumptions' | 'links'
    >);

type RuleNumber = keyof typeof INSIGHT_SEVERITY;

interface Finding {
  message: HealthText;
  /** The CHF it is about, in minor units; its size alone counts. */
  chfAtStake: number;
  /** The ways to its data, when they depend on what it finds. */
  links?: readonly HealthLink[];
}

export interface InsightRule {
  title: string;
  assessment: Assessment;
  /** The indicators it rests on, the first naming its dimension. Each has a value in `find`. */
  judges: readonly string[];
  /** There may be no such indicators: it then has nothing to check, which is not told. */
  mayNotApply?: true;
  /** For a rule that judges no indicator. */
  basis?: (beside: BesideIndicators) => Basis;
  /** Not checked when the Period they read is under `minPeriodDays`. */
  needsPeriod?: true;
  /** It reads their change, so each has one in `find`. */
  readsChange?: true;
  /** Why it can't be checked on the values its indicators have; null when it can. */
  lacks?: (read: ReadIndicator) => string | null;
  /** The rules it is told inside of when they fire: the first of them that stands on its own. */
  toldInside?: readonly RuleNumber[];
  condition: HealthText;
  /** What it finds; null when it does not fire. */
  find: (read: ReadIndicator, beside: BesideIndicators) => Finding | null;
}

export type Rule = readonly [RuleNumber, InsightRule];

const percent = (amount: number): NumberValue => ({ unit: 'percent', amount });
const months = (amount: number): NumberValue => ({ unit: 'months', amount });
const points = (amount: number): NumberValue => ({ unit: 'percentagePoints', amount });

function numberOf(value: IndicatorValue | null | undefined, what: string): number {
  if (!value || value.unit === 'date') throw new Error(`${what} has no number to judge`);
  return value.amount;
}

const valueOf = ({ id, value }: FinancialIndicator): number => numberOf(value, id);
const changeOf = ({ id, change }: FinancialIndicator): number => numberOf(change, id);

type NumberInput = Pick<CalculationInput, 'label'> & { amount: number };

/** The figure an indicator is worked out from, by its identifier; one that is not there is an error. */
function inputOf(
  { id, calculation }: FinancialIndicator,
  inputId: CalculationInputId,
): NumberInput {
  const input = calculation.inputs.find((one) => one.id === inputId);
  if (!input) throw new Error(`${id} is worked out from no "${inputId}"`);
  return { label: input.label, amount: numberOf(input.value, `${id}: ${inputId}`) };
}

const inputAmount = (indicator: FinancialIndicator, inputId: CalculationInputId): number =>
  inputOf(indicator, inputId).amount;

/** "from 30.0% to 27.0% (vs 22 Nov – 19 Feb)". */
const movedFrom = ({ earlier, change }: FinancialIndicator, now: IndicatorValue): HealthText => [
  'from ',
  earlier!,
  ' to ',
  now,
  ` (${change!.label}).`,
];

/** The Profit rate's move, down or up; what is at stake is that part of the Period's Income. */
function profitRateMoved(verb: 'fell' | 'rose', rate: FinancialIndicator): Finding {
  const moved = Math.abs(changeOf(rate));
  return {
    message: [`The Profit rate ${verb} by `, points(moved), ', ', ...movedFrom(rate, rate.value!)],
    chfAtStake: moved * inputAmount(rate, 'income'),
  };
}

/** Income or Expense, moved against the Comparison period. */
function flowMoved(
  flow: 'income' | 'expense',
  verb: 'fell' | 'rose',
  growth: FinancialIndicator,
): Finding {
  const { label, amount } = inputOf(growth, flow);
  return {
    message: [
      `${label} ${verb} by `,
      percent(Math.abs(valueOf(growth))),
      ', ',
      ...movedFrom(growth, chf(amount)),
    ],
    chfAtStake: changeOf(growth),
  };
}

const operatingDeficit: InsightRule = {
  title: 'Operating deficit',
  assessment: 'toWatch',
  judges: ['profit'],
  needsPeriod: true,
  condition: ['Profit is negative.'],
  find: (read) => {
    const profit = read('profit');
    const amount = valueOf(profit);
    if (amount >= 0) return null;
    return {
      message: [
        'Expense was ',
        chf(inputAmount(profit, 'expense')),
        ' and Income ',
        chf(inputAmount(profit, 'income')),
        ', which leaves a Profit of ',
        chf(amount),
        ' over the Period.',
      ],
      chfAtStake: amount,
    };
  },
};

const lowProfitRate: InsightRule = {
  title: 'Low Profit rate',
  assessment: 'toWatch',
  judges: ['profitRate'],
  needsPeriod: true,
  condition: [
    'The Profit rate is from ',
    percent(0),
    ' to under ',
    percent(RULE_THRESHOLDS.lowProfitRate),
    '.',
  ],
  find: (read) => {
    const rate = read('profitRate');
    const amount = valueOf(rate);
    if (amount < 0 || !isBelow(amount, RULE_THRESHOLDS.lowProfitRate)) return null;
    const profit = inputAmount(rate, 'profit');
    return {
      message: [
        'Profit was ',
        percent(amount),
        ' of Income over the Period: ',
        chf(profit),
        ' of ',
        chf(inputAmount(rate, 'income')),
        '.',
      ],
      chfAtStake: profit,
    };
  },
};

const deterioratingProfitability: InsightRule = {
  title: 'Deteriorating profitability',
  assessment: 'toWatch',
  judges: ['profitRate'],
  needsPeriod: true,
  readsChange: true,
  toldInside: ['FH-001'],
  condition: [
    'The Profit rate falls by ',
    points(RULE_THRESHOLDS.profitRateFall),
    ' or more against the Comparison period.',
  ],
  find: (read) => {
    const rate = read('profitRate');
    return isAtLeast(-changeOf(rate), RULE_THRESHOLDS.profitRateFall)
      ? profitRateMoved('fell', rate)
      : null;
  },
};

const incomeReduction: InsightRule = {
  title: 'Significant Income reduction',
  assessment: 'toWatch',
  judges: ['incomeGrowth'],
  needsPeriod: true,
  readsChange: true,
  toldInside: ['FH-001', 'FH-003'],
  condition: [
    'Income falls by ',
    percent(RULE_THRESHOLDS.incomeFall),
    ' or more against the Comparison period.',
  ],
  find: (read) => {
    const growth = read('incomeGrowth');
    return isAtLeast(-valueOf(growth), RULE_THRESHOLDS.incomeFall)
      ? flowMoved('income', 'fell', growth)
      : null;
  },
};

const expenseIncrease: InsightRule = {
  title: 'Significant Expense increase',
  assessment: 'toWatch',
  judges: ['expenseGrowth'],
  needsPeriod: true,
  readsChange: true,
  toldInside: ['FH-001', 'FH-003'],
  condition: [
    'Expense rises by ',
    percent(RULE_THRESHOLDS.expenseRise),
    ' or more against the Comparison period.',
  ],
  find: (read) => {
    const growth = read('expenseGrowth');
    return isAtLeast(valueOf(growth), RULE_THRESHOLDS.expenseRise)
      ? flowMoved('expense', 'rose', growth)
      : null;
  },
};

/** What Liquid asset coverage comes to, low or high; what is at stake is Liquid assets. */
function coverageFound(coverage: FinancialIndicator): Finding {
  const assets = inputAmount(coverage, 'liquidAssets');
  const { reference } = coverage;
  const read = reference.kind === 'stretch' ? ` (${reference.label.toLowerCase()})` : '';
  return {
    message: [
      'Liquid assets of ',
      chf(assets),
      ' would cover ',
      coverage.value!,
      ' of Expense, at ',
      chf(inputAmount(coverage, 'averageMonthlyExpense')),
      ` a month on average${read}.`,
    ],
    chfAtStake: assets,
  };
}

const limitedCoverage: InsightRule = {
  title: 'Limited liquid asset coverage',
  assessment: 'toWatch',
  judges: ['liquidAssetCoverage'],
  condition: ['Liquid asset coverage is under ', months(RULE_THRESHOLDS.lowCoverageMonths), '.'],
  find: (read) => {
    const coverage = read('liquidAssetCoverage');
    return isBelow(valueOf(coverage), RULE_THRESHOLDS.lowCoverageMonths)
      ? coverageFound(coverage)
      : null;
  },
};

const incomeConcentration: InsightRule = {
  title: 'Income Category concentration',
  assessment: 'neutral',
  judges: ['largestIncomeCategoryShare'],
  needsPeriod: true,
  condition: [
    'The largest Income Category is over ',
    percent(RULE_THRESHOLDS.incomeCategoryShare),
    ' of Income.',
  ],
  find: (read) => {
    const share = read('largestIncomeCategoryShare');
    const amount = valueOf(share);
    if (!isAbove(amount, RULE_THRESHOLDS.incomeCategoryShare)) return null;
    // Its label names the Category: "Largest Income Category: Pay › Salary".
    const { label, amount: income } = inputOf(share, 'largestCategory');
    return {
      message: [
        `${label}. It brought in `,
        percent(amount),
        ' of Income over the Period: ',
        chf(income),
        ' of ',
        chf(inputAmount(share, 'income')),
        '.',
      ],
      chfAtStake: income,
    };
  },
};

const irregularProfit: InsightRule = {
  title: 'Irregular monthly Profit',
  assessment: 'toWatch',
  judges: ['profitableMonths'],
  condition: [
    'Under ',
    percent(RULE_THRESHOLDS.profitableMonths),
    ' of the complete months have a Profit above zero.',
  ],
  find: (read) => {
    const profitable = read('profitableMonths');
    const share = valueOf(profitable);
    if (!isBelow(share, RULE_THRESHOLDS.profitableMonths)) return null;
    return {
      message: [
        'Profit was above zero in ',
        { unit: 'count', amount: inputAmount(profitable, 'profitableMonths') },
        ' of the ',
        { unit: 'count', amount: inputAmount(profitable, 'completeMonths') },
        ' complete months, or ',
        percent(share),
        '.',
      ],
      chfAtStake: inputAmount(read('averageMonthlyProfit'), 'overCompleteMonths'),
    };
  },
};

/** The part of the Outstanding balance a rise reaches first, as a sentence. */
const saronWords = ({ mortgageRisk }: BesideIndicators): HealthText => {
  const saron = mortgageRisk?.saron;
  if (!saron) return [];
  return [
    ' ',
    chf(saron.amount),
    ' of the Outstanding balance, or ',
    percent(saron.share),
    ', is in SARON Tranches today.',
  ];
};

const mortgageInterest: InsightRule = {
  title: 'Mortgage interest exposure',
  assessment: 'toWatch',
  judges: ['rateHeadroom', 'interestSensitivity'],
  mayNotApply: true,
  condition: [
    'The Rate headroom is under ',
    points(RULE_THRESHOLDS.rateHeadroom),
    ': one more point costs more than the Profit of the last 12 months, when that is above zero.',
  ],
  find: (read, beside) => {
    const headroom = read('rateHeadroom');
    if (!isBelow(valueOf(headroom), RULE_THRESHOLDS.rateHeadroom)) return null;
    const cost = valueOf(read('interestSensitivity'));
    return {
      message: [
        'One more percentage point on every Mortgage would cost ',
        chf(cost),
        ' a year, against a Profit of ',
        chf(inputAmount(headroom, 'profit')),
        ' over the last 12 months.',
        ...saronWords(beside),
      ],
      chfAtStake: cost,
    };
  },
};

/**
 * The statement leaves Capital out when there is none: nothing then for a cash flow to be driven by.
 * The other figures must then add up to it, or Capital was missed.
 */
function hasNoCapital(cashFlow: FinancialIndicator): boolean {
  const { inputs } = cashFlow.calculation;
  if (inputs.some(({ id }) => id === 'capital')) return false;
  const others = inputs.reduce((sum, { id, value }) => sum + numberOf(value, id), 0);
  if (others !== valueOf(cashFlow)) throw new Error('Net cash flow has Capital it does not list');
  return true;
}

const capitalDriven: InsightRule = {
  title: 'Capital-driven negative cash flow',
  assessment: 'neutral',
  judges: ['netCashFlow'],
  needsPeriod: true,
  condition: [
    'Profit is positive and Net cash flow negative, and Net cash flow would be zero or more without Capital.',
  ],
  find: (read) => {
    const cashFlow = read('netCashFlow');
    const amount = valueOf(cashFlow);
    const profit = inputAmount(cashFlow, 'profit');
    if (hasNoCapital(cashFlow)) return null;
    const capital = inputAmount(cashFlow, 'capital');
    const without = amount - capital;
    if (profit <= 0 || amount >= 0 || without < 0) return null;
    return {
      message: [
        'Net cash flow was ',
        chf(amount),
        ' over the Period, with a Profit of ',
        chf(profit),
        ' and Capital of ',
        chf(capital),
        '. Without Capital it would be ',
        chf(without),
        '.',
      ],
      chfAtStake: amount,
    };
  },
};

/** Net worth the Period opened with. */
const openingOf = (read: ReadIndicator): NumberInput =>
  inputOf(read('netWorthChange'), 'openingNetWorth');

const balanceChanges: InsightRule = {
  title: 'Material balance changes',
  assessment: 'neutral',
  judges: ['otherBalanceChanges', 'netWorthChange'],
  needsPeriod: true,
  lacks: (read) => {
    const { label, amount } = openingOf(read);
    return amount > 0 ? null : `${label} is ${emptyWord(amount)}.`;
  },
  condition: [
    'Other balance changes, either way, are over ',
    percent(RULE_THRESHOLDS.otherBalanceChanges),
    ' of a positive opening Net worth.',
  ],
  find: (read) => {
    const amount = valueOf(read('otherBalanceChanges'));
    const opening = openingOf(read).amount;
    const share = Math.abs(amount) / opening;
    if (!isAbove(share, RULE_THRESHOLDS.otherBalanceChanges)) return null;
    return {
      message: [
        'Other balance changes came to ',
        chf(amount),
        ' over the Period, or ',
        percent(share),
        ' of the ',
        chf(opening),
        ' Net worth opened with. They are what Net cash flow, the FX effect and the Valuation effect leave of the Change in Net worth.',
      ],
      chfAtStake: amount,
    };
  },
};

const improvingProfitability: InsightRule = {
  title: 'Improving profitability',
  assessment: 'positive',
  judges: ['profitRate'],
  needsPeriod: true,
  readsChange: true,
  condition: [
    'The Profit rate rises by ',
    points(RULE_THRESHOLDS.profitRateRise),
    ' or more against the Comparison period.',
  ],
  find: (read) => {
    const rate = read('profitRate');
    return isAtLeast(changeOf(rate), RULE_THRESHOLDS.profitRateRise)
      ? profitRateMoved('rose', rate)
      : null;
  },
};

const highCoverage: InsightRule = {
  title: 'High liquid asset coverage',
  assessment: 'neutral',
  judges: ['liquidAssetCoverage'],
  condition: ['Liquid asset coverage is over ', months(RULE_THRESHOLDS.highCoverageMonths), '.'],
  find: (read) => {
    const coverage = read('liquidAssetCoverage');
    return isAbove(valueOf(coverage), RULE_THRESHOLDS.highCoverageMonths)
      ? coverageFound(coverage)
      : null;
  },
};

const isLargeRise = ({ amount, earlier }: CategoryChange): boolean =>
  earlier > 0 &&
  amount > RULE_THRESHOLDS.categoryRiseMinor &&
  isAbove(amount / earlier, RULE_THRESHOLDS.categoryRise);

/** "in Living › Rent by CHF 2'500 (25.0%), from CHF 10'000 to CHF 12'500". */
const riseWords = ({ label, amount, percent: share, earlier, now }: CategoryChange): HealthText => [
  `in ${label} by `,
  chf(amount),
  ...(share === null ? [] : [' (', percent(share), ')']),
  ', from ',
  chf(earlier),
  ' to ',
  chf(now),
];

const categoryIncrease: InsightRule = {
  title: 'Significant Category increase',
  assessment: 'neutral',
  judges: [],
  basis: ({ yearlyCategoryIncreases: { note, confidence } }) => {
    if (note !== null) return { reason: { text: `${note}.` } };
    return {
      reason: null,
      dimension: 'spendingStructure',
      confidence,
      indicatorIds: [],
      assumptions: [
        'It reads the last 12 months and the 12 before, whatever the Period.',
        'A Category with no Expense in the 12 months before has no percentage, so it is left out.',
        'Expense is net of refunds; Transfers and what is still Unclassified are left out.',
      ],
      links: [],
    };
  },
  condition: [
    'An Expense Category rises by over ',
    percent(RULE_THRESHOLDS.categoryRise),
    ' and over ',
    chf(RULE_THRESHOLDS.categoryRiseMinor),
    ' in a year.',
  ],
  find: (_read, { yearlyCategoryIncreases: { label, increases } }) => {
    const risen = increases.filter(isLargeRise);
    if (risen.length === 0) return null;
    const named = risen.slice(0, SPENDING_STRUCTURE.namedIncreases);
    return {
      message: [
        'Expense rose ',
        ...named.flatMap((change, index) => [...(index > 0 ? ['; '] : []), ...riseWords(change)]),
        `. This compares the last 12 months with the 12 before (${label}).`,
        ...(risen.length > named.length
          ? [
              ' ',
              { unit: 'count', amount: risen.length } as const,
              ' Categories meet the condition: these rose most.',
            ]
          : []),
      ],
      chfAtStake: named.reduce((sum, { amount }) => sum + amount, 0),
      links: named.map((change) => ({
        label: `See the data behind ${change.label}`,
        href: change.href,
      })),
    };
  },
};

/** Every rule, by number. */
export const RULES: readonly Rule[] = [
  ['FH-001', operatingDeficit],
  ['FH-002', lowProfitRate],
  ['FH-003', deterioratingProfitability],
  ['FH-004', incomeReduction],
  ['FH-005', expenseIncrease],
  ['FH-006', limitedCoverage],
  ['FH-007', incomeConcentration],
  ['FH-008', irregularProfit],
  ['FH-009', mortgageInterest],
  ['FH-010', capitalDriven],
  ['FH-011', balanceChanges],
  ['FH-012', improvingProfitability],
  ['FH-013', highCoverage],
  ['FH-014', categoryIncrease],
];
