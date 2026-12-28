import type { ReactElement } from 'react';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** Financial health's Liquidity and resilience. */
export function LiquiditySection({ dimension }: DimensionProps): ReactElement {
  return <DimensionSection dimension={dimension} />;
}
