import type { DimensionResult, HealthReading } from './reading';

/** Financial health's Spending structure: no indicator yet, so the page leaves it out. */
export async function spendingStructure(_health: HealthReading): Promise<DimensionResult> {
  return { keyIndicatorId: null, indicators: [] };
}
