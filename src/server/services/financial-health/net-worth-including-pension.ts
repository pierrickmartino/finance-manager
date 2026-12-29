import type { ConfidenceReason } from '@/lib/financial-health/indicator';
import { NET_WORTH_INCLUDING_PENSION, PENSION_PATH, pensionAssetPath } from '@/lib/pension/links';
import { listPensionAssets } from '../pension';
import { chf } from './figures';
import { oldValueReasons } from './balance-confidence';
import { bothConfidences, partialFor } from './confidence';
import { knownNetWorth, type NetWorthReading } from './net-worth';
import type { HealthReading, Indicator } from './reading';

/** A reason for each Pension asset whose value is too old to stand today. */
async function oldAssetReasons({
  ctx,
  today,
  naming,
  writeDate,
}: HealthReading): Promise<ConfidenceReason[]> {
  const assets = await listPensionAssets(ctx, { date: today });
  return oldValueReasons(
    assets.map((asset) => ({
      ...asset,
      kind: 'Pension asset' as const,
      link: { label: 'Update its value', href: pensionAssetPath(asset.id) },
    })),
    { today, naming, writeDate },
  );
}

/** Net worth including pension (GLOSSARY), as Analytics' Account balances Card gives it, always
 * named in full; null when no Pension asset is worth anything today. */
export async function netWorthIncludingPensionIndicator(
  health: HealthReading,
  netWorth: NetWorthReading,
): Promise<Indicator | null> {
  const { pension } = netWorth.card;
  if (pension === null) return null;
  const { isKnown, confidence } = knownNetWorth(netWorth);
  const old = await oldAssetReasons(health);
  return {
    id: 'netWorthIncludingPension',
    label: NET_WORTH_INCLUDING_PENSION,
    description: 'Net worth with every Pension asset added, before tax.',
    value: isKnown ? chf(pension.netWorthIncludingPensionMinor) : null,
    reference: { kind: 'date', date: health.today },
    earlier: null,
    change: null,
    comparisonNote: "Not compared: it reads today's values",
    assessment: 'neutral',
    confidence: isKnown
      ? bothConfidences(confidence, partialFor(old))
      : { ...confidence, reasons: [...confidence.reasons, ...old] },
    calculation: {
      formula: 'Net worth + Pension assets',
      inputs: [
        {
          id: 'netWorth',
          label: 'Net worth',
          value: isKnown ? chf(netWorth.closing.amount) : null,
          href: netWorth.closing.href,
        },
        {
          id: 'pensionAssets',
          label: 'Pension assets',
          value: chf(pension.assetsMinor),
          href: PENSION_PATH,
        },
      ],
      limits: [
        'Pension assets are before tax, and mostly locked until retirement.',
        'It is not Net worth, which never counts them.',
      ],
    },
    href: pension.href,
    links: [],
  };
}
