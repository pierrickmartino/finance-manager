import type { DimensionResult, HealthReading } from './reading';

/** Financial health's Wealth accumulation: no indicator yet, so the page leaves it out. */
export async function wealth(_health: HealthReading): Promise<DimensionResult> {
  return { keyIndicatorId: null, indicators: [] };
}
