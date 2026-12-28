import type { ReactElement } from 'react';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** Financial health's Wealth accumulation. */
export function WealthSection({ dimension }: DimensionProps): ReactElement {
  return <DimensionSection dimension={dimension} />;
}
