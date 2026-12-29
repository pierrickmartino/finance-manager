import type { DataConfidence } from '@/lib/financial-health/indicator';
import type { FlowPart } from './flow-confidence';
import type { HealthReading } from './reading';

/** Data confidence of a flow over the Period, and of its change against the Comparison period. */
export interface StretchConfidences {
  value: DataConfidence;
  /** From the Comparison period's first day: a doubt then is one of the change, not of the value. */
  change: DataConfidence;
}

export async function stretchConfidences(
  { reading: { from, to }, comparison, flowConfidence }: HealthReading,
  part?: FlowPart,
): Promise<StretchConfidences> {
  const { period } = await comparison;
  const [value, change] = await Promise.all([
    flowConfidence({ from, to }, part),
    flowConfidence({ from: period.from, to }, part),
  ]);
  return { value, change };
}
