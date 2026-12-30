import type { DataConfidence } from '@/lib/financial-health/indicator';
import { totalEquity } from '@/lib/mortgages/equity';
import { mortgagePath, MORTGAGES_PATH } from '@/lib/mortgages/links';
import { realEstatePath } from '@/lib/real-estate/links';
import { listMortgageAccounts, type MortgagesOverview } from '../mortgages';
import { BALANCES_NOT_COMPARED, MORTGAGES_ONLY, NO_FX_RATE, UNSECURED_LEFT_OUT } from './sentences';
import { chf } from './figures';
import { bothConfidences, holdingReason, partialFor, unavailable } from './confidence';
import type { HealthReading, Indicator } from './reading';

/** Financial health's Equity (GLOSSARY), the Mortgages page's own figure. */

/**
 * Data confidence of a figure read from the Mortgages secured on Real Estate and its value (Equity,
 * Loan-to-value): the Mortgages naming no Real Estate, which it leaves out, the Real Estate securing
 * one with no Valuation yet, then the problems of the loan Accounts and Valuations it reads, and
 * of no other.
 */
export async function securedMortgagesConfidence(health: HealthReading): Promise<DataConfidence> {
  const [{ realEstate, unsecured }, accounts] = await Promise.all([
    health.mortgages,
    listMortgageAccounts(health.ctx),
  ]);
  const secured = new Set(
    accounts.filter(({ isSecured }) => isSecured).map(({ accountId }) => accountId),
  );
  const data = await health.balanceConfidence(['debt', 'realEstate'], {
    readsAccount: ({ account }) => secured.has(account.id),
  });
  const leftOut = unsecured.map(({ id, name }) =>
    holdingReason(
      health.naming,
      { kind: 'Mortgage', id, name },
      {
        problem: 'names no Real Estate and is not counted',
        link: { label: 'Open the Mortgage', href: mortgagePath(id) },
      },
    ),
  );
  const unvalued = realEstate
    .filter(({ valueDate, mortgages }) => valueDate === null && mortgages.length > 0)
    .map(({ id, name }) =>
      holdingReason(
        health.naming,
        { kind: 'Real Estate', id, name },
        {
          problem: 'has no Valuation and counts for nothing',
          link: { label: 'Add a Valuation', href: realEstatePath(id) },
        },
      ),
    );
  return bothConfidences(partialFor([...leftOut, ...unvalued]), data);
}

/** What the Mortgages secured on Real Estate owe, positive; null when one has no FX rate. */
const securedOwedMinor = ({ realEstate, totals }: MortgagesOverview, equityMinor: number | null) =>
  realEstate.length === 0 || equityMinor === null ? null : totals.valueMinor - equityMinor;

/** Null with neither Real Estate nor a Mortgage: there is nothing it could be of. */
export async function equityIndicator(health: HealthReading): Promise<Indicator | null> {
  const overview = await health.mortgages;
  if (overview.realEstate.length + overview.unsecured.length === 0) return null;
  const data = await securedMortgagesConfidence(health);
  const equityMinor = totalEquity(overview.realEstate);
  const owedMinor = securedOwedMinor(overview, equityMinor);
  return {
    id: 'equity',
    label: 'Equity',
    description: "What is ours of the Real Estate's value.",
    value: equityMinor === null ? null : chf(equityMinor),
    reference: { kind: 'date', date: health.today },
    earlier: null,
    change: null,
    comparisonNote: BALANCES_NOT_COMPARED,
    assessment: 'neutral',
    confidence: equityMinor === null ? unavailable(NO_FX_RATE, data) : data,
    calculation: {
      formula: 'Real Estate value − Outstanding balance of the Mortgages secured on it',
      inputs: [
        {
          id: 'realEstateValue',
          label: 'Real Estate value',
          value: chf(overview.totals.valueMinor),
          href: MORTGAGES_PATH,
        },
        {
          id: 'securedBalance',
          label: 'Outstanding balance secured on it',
          value: owedMinor === null ? null : chf(owedMinor),
          href: MORTGAGES_PATH,
        },
      ],
      limits: [MORTGAGES_ONLY, UNSECURED_LEFT_OUT],
    },
    href: MORTGAGES_PATH,
    links: [],
  };
}
