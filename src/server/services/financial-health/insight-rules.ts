import type {
  Assessment,
  FinancialIndicator,
  IndicatorValue,
  NumberValue,
} from '@/lib/financial-health/indicator';
import type { HealthText } from '@/lib/financial-health/insight';
import { isAbove, isAtLeast, isBelow } from './at-threshold';
import { RULE_THRESHOLDS, type INSIGHT_SEVERITY } from './thresholds';

/**
 * Financial health's rules, by number (spec 572): what each reads, when it fires and what it then
 * says. A rule reads Financial indicators only, never the database, and its words state figures
 * without advising. `insights.ts` runs them; thresholds and severities are in `thresholds.ts`.
 */

/** An indicator by its identifier. */
export type ReadIndicator = (id: string) => FinancialIndicator;

type RuleNumber = keyof typeof INSIGHT_SEVERITY;

interface Finding {
  message: HealthText;
  /** The CHF it is about, in minor units; its size alone counts. */
  chfAtStake: number;
}

export interface InsightRule {
  title: string;
  assessment: Assessment;
  /** The indicators it rests on, the first naming its dimension. Each has a value in `find`. */
  judges: readonly string[];
  /** Not checked when the Period they read is under `minPeriodDays`. */
  needsPeriod?: true;
  /** It reads their change, so each has one in `find`. */
  readsChange?: true;
  /** The rules it is told inside of when they fire: the first of them that stands on its own. */
  toldInside?: readonly RuleNumber[];
  condition: HealthText;
  /** What it finds; null when it does not fire. */
  find: (read: ReadIndicator) => Finding | null;
}

export type Rule = readonly [RuleNumber, InsightRule];

const percent = (amount: number): NumberValue => ({ unit: 'percent', amount });
const points = (amount: number): NumberValue => ({ unit: 'percentagePoints', amount });
const chf = (amount: number): NumberValue => ({ unit: 'chf', amount });

function numberOf(value: IndicatorValue | null | undefined, what: string): number {
  if (!value || value.unit === 'date') throw new Error(`${what} has no number to judge`);
  return value.amount;
}

const valueOf = ({ id, value }: FinancialIndicator): number => numberOf(value, id);
const changeOf = ({ id, change }: FinancialIndicator): number => numberOf(change, id);

/** The figure an indicator is worked out from, by its label. */
const inputOf = ({ id, calculation }: FinancialIndicator, label: string): number =>
  numberOf(calculation.inputs.find((input) => input.label === label)?.value, `${id}: ${label}`);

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
    chfAtStake: moved * inputOf(rate, 'Income'),
  };
}

/** Income or Expense, moved against the Comparison period. */
function flowMoved(
  label: 'Income' | 'Expense',
  verb: 'fell' | 'rose',
  growth: FinancialIndicator,
): Finding {
  return {
    message: [
      `${label} ${verb} by `,
      percent(Math.abs(valueOf(growth))),
      ', ',
      ...movedFrom(growth, chf(inputOf(growth, label))),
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
        chf(inputOf(profit, 'Expense')),
        ' and Income ',
        chf(inputOf(profit, 'Income')),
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
    const profit = inputOf(rate, 'Profit');
    return {
      message: [
        'Profit was ',
        percent(amount),
        ' of Income over the Period: ',
        chf(profit),
        ' of ',
        chf(inputOf(rate, 'Income')),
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
      ? flowMoved('Income', 'fell', growth)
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
      ? flowMoved('Expense', 'rose', growth)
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
    const [largest] = share.calculation.inputs;
    const income = numberOf(largest!.value, largest!.label);
    return {
      message: [
        `${largest!.label}. It brought in `,
        percent(amount),
        ' of Income over the Period: ',
        chf(income),
        ' of ',
        chf(inputOf(share, 'Income')),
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
    const months = read('profitableMonths');
    const share = valueOf(months);
    if (!isBelow(share, RULE_THRESHOLDS.profitableMonths)) return null;
    return {
      message: [
        'Profit was above zero in ',
        { unit: 'count', amount: inputOf(months, 'Months with a Profit above zero') },
        ' of the ',
        { unit: 'count', amount: inputOf(months, 'Complete months') },
        ' complete months, or ',
        percent(share),
        '.',
      ],
      chfAtStake: inputOf(read('averageMonthlyProfit'), 'Profit over the complete months'),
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

/** Every rule, by number. */
export const RULES: readonly Rule[] = [
  ['FH-001', operatingDeficit],
  ['FH-002', lowProfitRate],
  ['FH-003', deterioratingProfitability],
  ['FH-004', incomeReduction],
  ['FH-005', expenseIncrease],
  ['FH-007', incomeConcentration],
  ['FH-008', irregularProfit],
  ['FH-012', improvingProfitability],
];
