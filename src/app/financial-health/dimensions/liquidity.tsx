import type { ReactElement } from 'react';
import { LIQUID_ASSETS_CAVEAT } from '@/lib/financial-health/liquidity';
import type { LiquidityDimension } from '@/lib/financial-health/indicator';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** Financial health's Liquidity and resilience, with what Liquid assets never say under it. */
export function LiquiditySection({
  dimension,
  insights,
}: DimensionProps<LiquidityDimension>): ReactElement {
  return (
    <DimensionSection dimension={dimension} insights={insights}>
      <p className="mt-3 text-sm text-muted">{LIQUID_ASSETS_CAVEAT}</p>
    </DimensionSection>
  );
}
