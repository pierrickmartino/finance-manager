import type { ServiceContext } from '../context';
import type { OnDateInput } from '../dated-values';
import { totalPensionAssets } from '../pension';
import { runNetWorthPoints } from './balances';

/** Net worth plus every Pension asset's value on a date (GLOSSARY, ADR-0048). */
export interface NetWorthIncludingPension {
  /** CHF minor units. */
  totalMinor: number;
  /** An Account is left out for want of an FX rate. */
  isPartial: boolean;
}

/**
 * Net worth including pension on the date, null when no Pension asset is worth more than zero. Net
 * worth comes from the one function that sums it, which never sees a Pension asset.
 */
export async function getNetWorthIncludingPension(
  ctx: ServiceContext,
  { date }: OnDateInput,
): Promise<NetWorthIncludingPension | null> {
  const pensionAssetsMinor = await totalPensionAssets(ctx, { date });
  if (pensionAssetsMinor === 0) return null;
  const point = { key: date, label: date, isPartial: false, date };
  const { total, unconvertedCount } = await runNetWorthPoints(ctx, 'month', [point]);
  return { totalMinor: (total ?? 0) + pensionAssetsMinor, isPartial: unconvertedCount > 0 };
}
