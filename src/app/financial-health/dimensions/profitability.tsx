import type { ReactElement } from 'react';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** Financial health's Profitability. */
export function ProfitabilitySection({ dimension }: DimensionProps): ReactElement {
  return <DimensionSection dimension={dimension} />;
}
