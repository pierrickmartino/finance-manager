import type { FinancialHealth, FinancialIndicator } from '@/lib/financial-health/indicator';
import { presetPeriod, type PeriodPreset } from '@/lib/analytics/period';
import type { ServiceContext } from '@/server/services/context';
import { loadFinancialHealth } from '@/server/services/financial-health';

/** Financial health over a preset, once worked out; fails with no Transactions. */
export async function readHealth(
  ctx: ServiceContext,
  preset: PeriodPreset = 'rolling-90-days',
): Promise<FinancialHealth> {
  const { health } = await loadFinancialHealth(ctx, presetPeriod(preset));
  if (health === null) throw new Error('Financial health needs Transactions');
  return await health;
}

/** One indicator by its identifier, whichever dimension it is in. */
export function indicatorOf(health: FinancialHealth, id: string): FinancialIndicator {
  const found = health.dimensions
    .flatMap(({ indicators }) => indicators)
    .find((indicator) => indicator.id === id);
  if (!found) throw new Error(`No Financial indicator "${id}"`);
  return found;
}
