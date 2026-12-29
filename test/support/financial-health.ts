import type { FinancialHealth, FinancialIndicator } from '@/lib/financial-health/indicator';
import { presetPeriod, type Period, type PeriodPreset } from '@/lib/analytics/period';
import type { ServiceContext } from '@/server/services/context';
import { loadFinancialHealth } from '@/server/services/financial-health';

/** Its start on the tests' today, 20 May 2025, leaves March and April as complete months. */
export const SINCE_20_FEBRUARY: Period = { kind: 'custom', from: '2025-02-20' };

/** Financial health over a Period, or a preset's, once worked out; fails with no Transactions. */
export async function readHealth(
  ctx: ServiceContext,
  period: Period | PeriodPreset = SINCE_20_FEBRUARY,
): Promise<FinancialHealth> {
  const { health } = await loadFinancialHealth(
    ctx,
    typeof period === 'string' ? presetPeriod(period) : period,
  );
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
