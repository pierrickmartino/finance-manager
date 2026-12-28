import type { DimensionResult, HealthReading } from './reading';

/** Financial health's Income stability: no indicator yet, so the page leaves it out. */
export async function incomeStability(_health: HealthReading): Promise<DimensionResult> {
  return { keyIndicatorId: null, indicators: [] };
}
