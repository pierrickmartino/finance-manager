import { analyticsAccountsHref, analyticsDrillUrl } from '@/lib/analytics/links';
import { monthIndex, monthStart, addDays } from '@/lib/dates';
import type {
  Calculation,
  CalculationInput,
  DataConfidence,
  IndicatorReference,
} from '@/lib/financial-health/indicator';
import { LIQUID_ASSETS_CAVEAT } from '@/lib/financial-health/liquidity';
import { PENSION_PATH } from '@/lib/pension/links';
import type { BalanceSide, HeldBalances } from '../analytics/account-balances';
import { byGroupType, typeTotal } from '../analytics/by-group-type';
import { flowFigures } from '../analytics/flow-figures';
import { runReportQuery } from '../reporting';
import type { DateSpan } from '../reporting/periods';
import { BALANCES_NOT_COMPARED } from './sentences';
import { chf, emptyWord } from './figures';
import { bothConfidences, partialFor, unavailable } from './confidence';
import type { DimensionResult, HealthReading, Indicator } from './reading';
import { LIQUID_ASSET_COVERAGE } from './thresholds';

/**
 * Financial health's Liquidity and resilience: today's Liquid assets, as Analytics' Account
 * balances Card gives them, and how many months of Expense they come to (GLOSSARY: Liquid asset
 * coverage), and how much of them sits in one Account. None of it follows the Period.
 */

/** Today's Liquid assets, and the ways to them. */
interface LiquidAssets {
  /** Null when nothing in them can be counted. */
  totalMinor: number | null;
  /** The Accounts today, leading back to the page. */
  href: string;
  /** To the Life policies counted in them, when there are some. */
  links: Indicator['links'];
}

const liquidAssetsInput = ({ totalMinor, href }: LiquidAssets): CalculationInput => ({
  id: 'liquidAssets',
  label: 'Liquid assets',
  value: totalMinor === null ? null : chf(totalMinor),
  href,
});

function liquidAssetsIndicator(
  assets: LiquidAssets,
  today: string,
  data: DataConfidence,
): Indicator {
  const { totalMinor, href, links } = assets;
  return {
    id: 'liquidAssets',
    label: 'Liquid assets',
    description: 'What the household can use today.',
    value: totalMinor === null ? null : chf(totalMinor),
    reference: { kind: 'date', date: today },
    earlier: null,
    change: null,
    comparisonNote: BALANCES_NOT_COMPARED,
    assessment: 'neutral',
    confidence:
      totalMinor === null ? unavailable('No balance counts in Liquid assets today.', data) : data,
    calculation: {
      formula: 'Every balance but a loan or 3a Account, plus Life policies not tied to 3a',
      inputs: [liquidAssetsInput(assets)],
      limits: [LIQUID_ASSETS_CAVEAT, 'What a credit card Account owes is taken off.'],
    },
    href,
    links,
  };
}

/** The complete calendar months coverage reads. */
interface CoverageMonths {
  /** How many the Transactions cover, up to the most it reads. */
  count: number;
  /** Those months; every month it would read when there are too few of them. */
  dates: DateSpan;
}

function coverageMonths({ today, dataStart }: HealthReading): CoverageMonths {
  const { months, minMonths } = LIQUID_ASSET_COVERAGE;
  const thisMonth = monthIndex(today);
  const first = dataStart.firstTransaction ?? today;
  const isFirstWhole = monthStart(monthIndex(first)) === first;
  const firstWhole = monthIndex(first) + (isFirstWhole ? 0 : 1);
  const count = Math.min(months, Math.max(0, thisMonth - firstWhole));
  const read = count < minMonths ? months : count;
  return {
    count,
    dates: { from: monthStart(thisMonth - read), to: addDays(monthStart(thisMonth), -1) },
  };
}

/** Why there is no coverage; null when there is one. */
function noCoverage(
  { count }: CoverageMonths,
  totalMinor: number | null,
  expenseMinor: number,
): string | null {
  const { minMonths } = LIQUID_ASSET_COVERAGE;
  if (count < minMonths) {
    return `It needs at least ${minMonths} complete months of Transactions: there ${count === 1 ? 'is' : 'are'} ${count}.`;
  }
  if (totalMinor === null) return 'No balance counts in Liquid assets today.';
  if (totalMinor <= 0) return `Liquid assets are ${emptyWord(totalMinor)}.`;
  if (expenseMinor <= 0) return `Expense is ${emptyWord(expenseMinor)} over these months.`;
  return null;
}

function coverageCalculation(
  assets: LiquidAssets,
  { expense, average, href }: { expense: number; average: number | null; href: string },
): Calculation {
  const { months, minMonths } = LIQUID_ASSET_COVERAGE;
  return {
    formula: 'Liquid assets ÷ average monthly Expense',
    inputs: [
      liquidAssetsInput(assets),
      { id: 'expense', label: 'Expense over these months', value: chf(expense), href },
      {
        id: 'averageMonthlyExpense',
        label: 'Average monthly Expense',
        value: average === null ? null : chf(average),
      },
    ],
    limits: [
      LIQUID_ASSETS_CAVEAT,
      `It reads the last ${months} complete calendar months, or the ${minMonths} to ${months - 1} there are, whatever the Period.`,
    ],
  };
}

async function coverageIndicator(
  health: HealthReading,
  assets: LiquidAssets,
  balances: DataConfidence,
): Promise<Indicator> {
  const { months, minMonths } = LIQUID_ASSET_COVERAGE;
  const read = coverageMonths(health);
  const { count, dates } = read;
  const [report, flows] = await Promise.all([
    runReportQuery(health.ctx, byGroupType({ kind: 'fixed', ...dates })),
    health.flowConfidence(dates),
  ]);
  const data = bothConfidences(balances, flows);
  const { expense } = flowFigures(typeTotal(report, 'income'), typeTotal(report, 'expense'));
  const isEnough = count >= minMonths;
  const average = isEnough ? expense / count : null;
  const reason = noCoverage(read, assets.totalMinor, expense);
  const short =
    count < months
      ? [{ text: `The average is over ${count} complete months: there are not ${months} yet.` }]
      : [];
  const reference: IndicatorReference = {
    kind: 'stretch',
    label: `Last ${isEnough ? count : months} complete months`,
    ...dates,
  };
  const href = analyticsDrillUrl(health.reading.page, report.query, { row: 'expense' });
  return {
    id: 'liquidAssetCoverage',
    label: 'Liquid asset coverage',
    description: "How long today's Liquid assets would cover our usual Expense.",
    value: reason === null ? { unit: 'months', amount: assets.totalMinor! / average! } : null,
    reference,
    earlier: null,
    change: null,
    comparisonNote: "Not compared: it reads today's Liquid assets",
    assessment: 'neutral',
    confidence: reason === null ? partialFor(short, data) : unavailable(reason, data),
    calculation: coverageCalculation(assets, { expense, average, href }),
    href: assets.href,
    links: assets.links,
  };
}

/** What Liquid assets hold above zero: the largest Account's balance, and all of it. */
function positiveBalances({ accounts, lifePolicies }: HeldBalances): {
  largest: number;
  positive: number;
} {
  const isLiquid = ({ side }: { side: BalanceSide }) => side === 'liquidAssets';
  const inAccounts = accounts
    .filter(isLiquid)
    .map(({ chf: value }) => value?.amountMinor ?? 0)
    .filter((amountMinor) => amountMinor > 0);
  const inPolicies = lifePolicies.filter(isLiquid).map(({ valueMinor }) => valueMinor);
  const largest = Math.max(0, ...inAccounts);
  const positive = [...inAccounts, ...inPolicies].reduce((sum, amount) => sum + amount, 0);
  return { largest, positive };
}

/** The largest Account's part of what Liquid assets hold, never saying which Account it is. */
function concentrationIndicator(
  held: HeldBalances,
  { href, links }: LiquidAssets,
  today: string,
  data: DataConfidence,
): Indicator {
  const { largest, positive } = positiveBalances(held);
  return {
    id: 'largestAccountConcentration',
    label: 'Largest Account concentration',
    description: 'How much of the positive balances in Liquid assets sits in the largest Account.',
    value: largest === 0 ? null : { unit: 'percent', amount: largest / positive },
    reference: { kind: 'date', date: today },
    earlier: null,
    change: null,
    comparisonNote: BALANCES_NOT_COMPARED,
    assessment: 'neutral',
    confidence:
      largest === 0
        ? unavailable('No Account in Liquid assets has a positive balance.', data)
        : data,
    calculation: {
      formula: 'Largest positive Account balance ÷ sum of the positive balances in Liquid assets',
      inputs: [
        {
          id: 'largestAccount',
          label: 'Largest Account balance',
          value: largest === 0 ? null : chf(largest),
          href,
        },
        {
          id: 'positiveBalances',
          label: 'Sum of the positive balances',
          value: chf(positive),
          href,
        },
      ],
      limits: [
        'Life policies not tied to 3a count in the sum, never as the largest Account.',
        'What an Account owes, a credit card included, is left out.',
      ],
    },
    href,
    links,
  };
}

export async function liquidity(health: HealthReading): Promise<DimensionResult<'liquidity'>> {
  const { today, reading } = health;
  const [card, held, balances] = await Promise.all([
    health.accountBalances,
    health.heldBalances,
    health.balanceConfidence(['liquidAssets']),
  ]);
  const hasLifePolicy = held.lifePolicies.some(({ side }) => side === 'liquidAssets');
  const assets: LiquidAssets = {
    totalMinor: card.liquidAssets.total,
    href: analyticsAccountsHref(reading.page, today),
    links: hasLifePolicy ? [{ label: 'See the Life policies', href: PENSION_PATH }] : [],
  };
  return {
    keyIndicatorId: 'liquidAssetCoverage',
    indicators: [
      liquidAssetsIndicator(assets, today, balances),
      await coverageIndicator(health, assets, balances),
      concentrationIndicator(held, assets, today, balances),
    ],
  };
}
