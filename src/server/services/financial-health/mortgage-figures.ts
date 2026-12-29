import type { MortgageRisk } from '@/lib/financial-health/debt';
import type { DataConfidence } from '@/lib/financial-health/indicator';
import { MORTGAGES_PATH } from '@/lib/mortgages/links';
import {
  listMortgageAccounts,
  type MortgageOverview,
  type MortgagesOverview,
  readRateStress,
} from '../mortgages';
import { MORTGAGES_ONLY, NO_FX_RATE, UNSECURED_LEFT_OUT } from './sentences';
import { chf } from './figures';
import { unavailable } from './confidence';
import { equityIndicator, securedMortgagesConfidence } from './equity';
import { onToday, outstandingBalanceIndicator, readOwed } from './outstanding-balance';
import { interestSensitivityIndicator, mortgageRiskOf, rateHeadroomIndicator } from './rate-rise';
import type { HealthReading, Indicator } from './reading';

/**
 * Financial health's figures of the household's Mortgages: what they owe today, against what, and
 * until when, as the Mortgages page's totals give them. They come from the Mortgages and the loan
 * Accounts linked to them, never from Debt or an Account's name: a car loan is in none of them.
 */

/** Every Mortgage, one naming no Real Estate included. */
const allMortgages = ({ realEstate, unsecured }: MortgagesOverview): MortgageOverview[] => [
  ...realEstate.flatMap(({ mortgages }) => mortgages),
  ...unsecured,
];

function loanToValueIndicator(
  overview: MortgagesOverview,
  data: DataConfidence,
  today: string,
): Indicator {
  const { loanToValue, valueMinor } = overview.totals;
  const securedMinor = loanToValue === null ? null : loanToValue * valueMinor;
  const reason = valueMinor === 0 ? 'No Real Estate has a value today.' : NO_FX_RATE;
  return {
    ...onToday(today),
    id: 'loanToValue',
    label: 'Loan-to-value',
    description: "How much of the Real Estate's value is owed on the Mortgages secured on it.",
    value: loanToValue === null ? null : { unit: 'percent', amount: loanToValue },
    confidence: loanToValue === null ? unavailable(reason, data) : data,
    calculation: {
      formula: 'Outstanding balance of the Mortgages secured on Real Estate ÷ Real Estate value',
      inputs: [
        {
          id: 'securedBalance',
          label: 'Outstanding balance secured on it',
          value: securedMinor === null ? null : chf(securedMinor),
          href: MORTGAGES_PATH,
        },
        {
          id: 'realEstateValue',
          label: 'Real Estate value',
          value: chf(valueMinor),
          href: MORTGAGES_PATH,
        },
      ],
      limits: [MORTGAGES_ONLY, UNSECURED_LEFT_OUT],
    },
  };
}

function nextMaturityIndicator(
  mortgages: readonly MortgageOverview[],
  data: DataConfidence,
  today: string,
): Indicator {
  const [next] = mortgages
    .flatMap(({ nextMaturity }) => (nextMaturity ? [nextMaturity.maturityDate] : []))
    .sort();
  return {
    ...onToday(today),
    id: 'nextMaturityDate',
    label: 'Next Maturity date',
    description: 'When the next Tranche has to be repaid or refinanced.',
    value: next === undefined ? null : { unit: 'date', date: next },
    comparisonNote: null,
    confidence:
      next === undefined ? unavailable('No open Tranche has a Maturity date ahead.', data) : data,
    calculation: {
      formula: "The soonest Maturity date after today among the Mortgages' open Tranches",
      inputs: [],
      limits: ['A Tranche with no Maturity date, or whose date has passed, is left out.'],
    },
  };
}

/** The Mortgages' own figures, and what the page says of a rise in their rates. */
export interface MortgageFigures {
  /** None with no Mortgage. */
  indicators: Indicator[];
  /** Null with no Mortgage. */
  mortgageRisk: MortgageRisk | null;
}

export async function mortgageFigures(health: HealthReading): Promise<MortgageFigures> {
  const { today } = health;
  const overview = await health.mortgages;
  const mortgages = allMortgages(overview);
  if (mortgages.length === 0) return { indicators: [], mortgageRisk: null };
  const loans = new Set((await listMortgageAccounts(health.ctx)).map(({ accountId }) => accountId));
  const readsAccount = ({ account }: { account: { id: string } }) => loans.has(account.id);
  const [balances, dates, secured, equity, stress] = await Promise.all([
    health.balanceConfidence(['debt'], { readsAccount }),
    health.balanceConfidence(['debt'], { readsAccount, convertsToChf: false }),
    securedMortgagesConfidence(health),
    equityIndicator(health),
    readRateStress(health.ctx, overview),
  ]);
  const owed = readOwed(overview, balances);
  const indicators = [
    outstandingBalanceIndicator(owed, today),
    loanToValueIndicator(overview, secured, today),
    // The one in Wealth accumulation, under an id of its own: ids are unique on the page.
    ...(equity ? [{ ...equity, id: 'mortgageEquity' }] : []),
    nextMaturityIndicator(mortgages, dates, today),
    interestSensitivityIndicator(owed, today),
    await rateHeadroomIndicator(health, stress, balances),
  ];
  return { indicators, mortgageRisk: mortgageRiskOf(stress) };
}
