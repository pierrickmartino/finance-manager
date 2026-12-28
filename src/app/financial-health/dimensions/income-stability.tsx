import type { ReactElement } from 'react';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** Financial health's Income stability. */
export function IncomeStabilitySection({ dimension }: DimensionProps): ReactElement {
  return <DimensionSection dimension={dimension} />;
}
