import { owedOf } from '@/lib/mortgages/owed';
import { analyticsAccountsHref } from '@/lib/analytics/links';
import { NET_WORTH_SIDES } from './balance-confidence';
import { unavailable } from './confidence';
import { readGrossAssets } from './gross-assets';
import { chf, emptyWord } from './liquidity';
import { mortgageFigures } from './mortgage-figures';
import type { DimensionResult, HealthReading } from './reading';

/**
 * Financial health's Debt and financing: how indebted the household is, over every loan, then what
 * its Mortgages owe and what a rise of their rates would cost, over the Mortgages alone
 * (`./mortgage-figures.ts`). None of it follows the Period.
 */

type Indicator = DimensionResult['indicators'][number];

/** What Debt and the gross assets come to today; null when nothing in them can be counted. */
interface DebtAndAssets {
  /** Positive; zero with no loan Account. */
  owedMinor: number | null;
  assetsMinor: number | null;
  /** The name of the first subtotal below zero, if any: no share of the sum means anything then. */
  negativePart: string | null;
}

/** Why there is no ratio; null when there is one. */
function noRatio({ owedMinor, assetsMinor, negativePart }: DebtAndAssets): string | null {
  if (owedMinor === null) return 'No loan has an FX rate to convert what it owes to CHF.';
  if (assetsMinor === null)
    return 'No balance counts in Liquid assets, Locked or Real Estate today.';
  if (negativePart !== null) return `The ${negativePart} subtotal is negative.`;
  if (assetsMinor <= 0)
    return `Liquid assets, Locked and Real Estate add up to ${emptyWord(assetsMinor)}.`;
  return null;
}

async function debtToAssetRatio(health: HealthReading): Promise<Indicator> {
  const [card, held, assets, data] = await Promise.all([
    health.accountBalances,
    health.heldBalances,
    readGrossAssets(health),
    health.balanceConfidence(NET_WORTH_SIDES),
  ]);
  const href = analyticsAccountsHref(health.reading.page, health.today);
  const hasLoan = held.accounts.some(({ side }) => side === 'debt');
  const owedMinor = card.debt.total === null ? (hasLoan ? null : 0) : owedOf(card.debt.total);
  const parts = assets?.parts ?? [];
  const reason = noRatio({
    owedMinor,
    assetsMinor: assets?.total ?? null,
    negativePart: parts.find(({ amount }) => amount < 0)?.label ?? null,
  });
  return {
    id: 'debtToAssetRatio',
    label: 'Debt-to-asset ratio',
    description: 'How much of what the household holds is owed on loans.',
    value: reason === null ? { unit: 'percent', amount: owedMinor! / assets!.total } : null,
    reference: { kind: 'date', date: health.today },
    earlier: null,
    change: null,
    comparisonNote: "Not compared: it reads today's balances",
    assessment: 'neutral',
    confidence: reason === null ? data : unavailable(reason, data),
    calculation: {
      formula: 'Debt ÷ (Liquid assets + Locked + Real Estate)',
      inputs: [
        { label: 'Debt', value: owedMinor === null ? null : chf(owedMinor), href },
        ...parts.map((part) => ({ label: part.label, value: chf(part.amount), href: part.href })),
      ],
      limits: [
        'Debt is every loan Account, Mortgages and other loans alike.',
        'What a credit card Account owes is taken off Liquid assets, not counted in Debt.',
        'Pension assets are left out.',
      ],
    },
    href,
    links: [],
  };
}

export async function debt(health: HealthReading): Promise<DimensionResult> {
  const [ratio, mortgages] = await Promise.all([debtToAssetRatio(health), mortgageFigures(health)]);
  return {
    keyIndicatorId: ratio.id,
    indicators: [ratio, ...mortgages.indicators],
    mortgageRisk: mortgages.mortgageRisk,
  };
}
