import type { DimensionResult, HealthReading } from './reading';

/** Financial health's Debt and financing: no indicator yet, so the page leaves it out. */
export async function debt(_health: HealthReading): Promise<DimensionResult> {
  return { keyIndicatorId: null, indicators: [] };
}
