import { analyticsAccountsHref } from '@/lib/analytics/links';
import type { GrossAssets, GrossAssetsPart } from '@/lib/financial-health/wealth';
import type { HeldBalances } from '../analytics/account-balances';
import type { HeldSide } from './balance-confidence';
import { unavailable } from './confidence';
import { chf } from './liquidity';
import type { DimensionResult, HealthReading } from './reading';

/**
 * Financial health's gross assets: what the household holds before Debt, as the subtotals of
 * Analytics' Account balances Card, and each one's share when a share means something.
 */

const SIDES = [
  { id: 'liquidAssets', label: 'Liquid assets' },
  { id: 'locked', label: 'Locked' },
  { id: 'realEstate', label: 'Real Estate' },
] as const satisfies readonly { id: HeldSide; label: string }[];

/** Which subtotals a negative balance is taken off; null when there is none. */
function nettedNote({ accounts }: HeldBalances): string | null {
  const netted = SIDES.filter(({ id }) =>
    accounts.some(({ side, chf: value }) => side === id && value !== null && value.amountMinor < 0),
  );
  if (netted.length === 0) return null;
  const names = netted.map(({ label }) => label).join(' and ');
  return `Negative balances are netted in ${names}: what those Accounts owe is taken off.`;
}

/** Null when nothing counts in any of them. */
export async function readGrossAssets(health: HealthReading): Promise<GrossAssets | null> {
  const [card, held] = await Promise.all([health.accountBalances, health.heldBalances]);
  const accountsHref = analyticsAccountsHref(health.reading.page, health.today);
  const counted = SIDES.flatMap(({ id, label }) => {
    const { total, totalHref } = card[id];
    if (total === null) return [];
    return [{ id, label, amount: total, href: id === 'realEstate' ? totalHref : accountsHref }];
  });
  if (counted.length === 0) return null;
  const total = counted.reduce((sum, { amount }) => sum + amount, 0);
  const hasShares = total > 0 && counted.every(({ amount }) => amount >= 0);
  return {
    total,
    parts: counted.map((part): GrossAssetsPart => ({
      ...part,
      share: hasShares ? part.amount / total : null,
    })),
    nettedNote: nettedNote(held),
  };
}

export async function grossAssetsIndicator(
  health: HealthReading,
  assets: GrossAssets | null,
): Promise<DimensionResult['indicators'][number]> {
  const { reading, today } = health;
  const data = await health.balanceConfidence(SIDES.map(({ id }) => id));
  return {
    id: 'grossAssets',
    label: 'Gross assets',
    description: 'What the household holds, before what it owes on loans.',
    value: assets && chf(assets.total),
    reference: { kind: 'date', date: today },
    earlier: null,
    change: null,
    comparisonNote: "Not compared: it reads today's balances",
    assessment: 'neutral',
    confidence:
      assets === null
        ? unavailable('No balance counts in Liquid assets, Locked or Real Estate today.', data)
        : data,
    calculation: {
      formula: 'Liquid assets + Locked + Real Estate',
      inputs: (assets?.parts ?? []).map(({ label, amount, href }) => ({
        label,
        value: chf(amount),
        href,
      })),
      limits: [
        'Debt and Pension assets are left out.',
        ...(assets?.nettedNote ? [assets.nettedNote] : []),
      ],
    },
    href: analyticsAccountsHref(reading.page, today),
    links: [],
  };
}
