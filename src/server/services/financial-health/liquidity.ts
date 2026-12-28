import type { DimensionResult, HealthReading } from './reading';

/** Financial health's Liquidity and resilience: no indicator yet, so the page leaves it out. */
export async function liquidity(_health: HealthReading): Promise<DimensionResult> {
  return { keyIndicatorId: null, indicators: [] };
}
