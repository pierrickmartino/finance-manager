import type {
  CalculationInput,
  DataConfidence,
  IndicatorReference,
} from '@/lib/financial-health/indicator';
import {
  NET_WORTH_STEPS,
  type NetWorthBridge,
  type NetWorthStepId,
} from '@/lib/financial-health/wealth';
import type {
  AnalyticsProfitAndLoss,
  ProfitAndLossRow,
  ProfitAndLossRowId,
} from '../analytics/profit-and-loss';
import { chf, chfChange, rowInput } from './figures';
import { isForeign, NET_WORTH_SIDES } from './balance-confidence';
import { bothEnds, dataStartNote, knownNetWorth, type NetWorthReading } from './net-worth';
import { stretchConfidences, type StretchConfidences } from './stretch-confidences';
import type { HealthReading, Indicator } from './reading';

/**
 * Financial health's Change in Net worth and the four things that make it up, each the Profit and
 * loss's row, so the two pages agree and the parts add up to the whole.
 */

/** The statement's row; none for a part it leaves out, which moved nothing. */
const rowOf = ({ rows }: AnalyticsProfitAndLoss, id: ProfitAndLossRowId) =>
  rows.find((row) => row.id === id);

/** What a part says of itself: how it is worked out, whatever it comes to. */
interface PartWords {
  description: string;
  formula: string;
  limits: readonly string[];
}

const PART_WORDS: Record<NetWorthStepId, PartWords> = {
  netCashFlow: {
    description: 'What money in and out of the household did to Net worth.',
    formula: 'Profit + Capital + Unclassified',
    limits: [
      'Transfers are left out: a Principal repayment or a 3a contribution between our Accounts is neither money in nor out.',
    ],
  },
  fxEffect: {
    description: 'What FX rates moving did to Net worth.',
    formula: 'What balances outside CHF gained or lost in CHF as their FX rates moved',
    limits: ['It is zero when no Account outside CHF held or moved money.'],
  },
  valuationEffect: {
    description: 'What the values entered for Real Estate and Life policies did to Net worth.',
    formula: 'Each value at the end of the Period − its value at the start',
    limits: [
      'It follows the values entered by hand, on the days they are dated.',
      'Pension assets never count in it.',
    ],
  },
  otherBalanceChanges: {
    description: 'What moved Net worth and is none of the other three.',
    formula: 'Change in Net worth − Net cash flow − FX effect − Valuation effect',
    limits: [
      "It holds an Account's opening balance, a loan's Balance snapshots, Accounts with no FX rate and money in transit between two Accounts.",
    ],
  },
};

/** The figures a part is worked out from: other rows, or its own amount when it is measured. */
function partInputs(statement: AnalyticsProfitAndLoss, id: NetWorthStepId): CalculationInput[] {
  const from: Record<NetWorthStepId, readonly ProfitAndLossRowId[]> = {
    netCashFlow: ['profit', 'capital', 'unclassified'],
    fxEffect: ['fxEffect'],
    valuationEffect: ['valuationEffect'],
    otherBalanceChanges: ['netWorthChange', 'netCashFlow', 'fxEffect', 'valuationEffect'],
  };
  return from[id].flatMap((rowId) => {
    const row = rowOf(statement, rowId);
    return row ? [rowInput(row)] : [];
  });
}

/** An amount of the statement over the Period, against its Comparison period. */
const rowFigures = (row: ProfitAndLossRow, note: string | null, confidence: DataConfidence) => ({
  value: chf(row.value),
  earlier: row.earlier === null ? null : chf(row.earlier),
  change: row.change && chfChange(row.change, confidence),
  comparisonNote: row.change ? null : note,
});

/** A figure read from balances: what casts doubt on one today does on its change too. */
const ofBalances = (confidence: DataConfidence): StretchConfidences => ({
  value: confidence,
  change: confidence,
});

/** Each part answers only for what it reads: an old Valuation casts no doubt on the FX effect. */
async function partConfidences(
  health: HealthReading,
  netWorth: NetWorthReading,
): Promise<Record<NetWorthStepId, StretchConfidences>> {
  const [netCashFlow, fxEffect, valuationEffect] = await Promise.all([
    stretchConfidences(health, { countsCapital: true }),
    health.balanceConfidence(NET_WORTH_SIDES, {
      readsAccount: isForeign,
      readsValues: false,
    }),
    health.balanceConfidence(NET_WORTH_SIDES, { readsAccount: () => false }),
  ]);
  return {
    netCashFlow,
    fxEffect: ofBalances(fxEffect),
    valuationEffect: ofBalances(valuationEffect),
    otherBalanceChanges: ofBalances(netWorth.confidence),
  };
}

export async function netWorthChangeIndicators(
  health: HealthReading,
  netWorth: NetWorthReading,
  statement: AnalyticsProfitAndLoss,
): Promise<Indicator[]> {
  const { from, to } = health.reading;
  const reference: IndicatorReference = { kind: 'period', from, to };
  const confidences = await partConfidences(health, netWorth);
  const partOf = ({ id, label }: (typeof NET_WORTH_STEPS)[number]): Indicator => {
    const row = rowOf(statement, id);
    const note = id === 'netCashFlow' ? statement.comparisonNote : dataStartNote(netWorth);
    const { description, formula, limits } = PART_WORDS[id];
    return {
      id,
      label,
      description,
      reference,
      ...(row
        ? rowFigures(row, note, confidences[id].change)
        : { value: chf(0), earlier: null, change: null, comparisonNote: null }),
      assessment: 'neutral',
      confidence: confidences[id].value,
      calculation: { formula, inputs: partInputs(statement, id), limits },
      href: row?.href ?? netWorth.closing.href,
      links: [],
    };
  };
  return [
    changeIndicator(netWorth, rowOf(statement, 'netWorthChange')!, reference),
    ...NET_WORTH_STEPS.map(partOf),
  ];
}

function changeIndicator(
  netWorth: NetWorthReading,
  row: ProfitAndLossRow,
  reference: IndicatorReference,
): Indicator {
  const { isKnown, confidence } = knownNetWorth(netWorth);
  const figures = rowFigures(row, dataStartNote(netWorth), confidence);
  return {
    id: 'netWorthChange',
    label: row.label,
    description: 'How far Net worth moved over the Period, whatever moved it.',
    reference,
    ...(isKnown ? figures : { ...figures, value: null, earlier: null, change: null }),
    assessment: 'neutral',
    confidence,
    calculation: {
      formula: 'Net worth today − Net worth at the start of the Period',
      inputs: bothEnds(netWorth),
      limits: [
        'It is Net cash flow, the FX effect, the Valuation effect and Other balance changes together.',
      ],
    },
    href: row.href,
    links: [],
  };
}

/** The bridge from opening to closing Net worth; null when closing Net worth is unknown. */
export function netWorthBridge(
  netWorth: NetWorthReading,
  statement: AnalyticsProfitAndLoss,
): NetWorthBridge | null {
  if (!knownNetWorth(netWorth).isKnown) return null;
  const { start, today, opening, closing } = netWorth;
  return {
    opening: { date: start, ...opening },
    steps: NET_WORTH_STEPS.map(({ id, label }) => {
      const row = rowOf(statement, id);
      return { id, label, amount: row?.value ?? 0, href: row?.href ?? closing.href };
    }),
    closing: { date: today, ...closing },
  };
}
