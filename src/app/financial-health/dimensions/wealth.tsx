import type { ReactElement } from 'react';
import type { WealthDimension } from '@/lib/financial-health/indicator';
import { DimensionSection, type DimensionProps } from '../dimension-section';
import { GrossAssetsStrip } from './gross-assets-strip';
import { NetWorthBridgeChart } from './net-worth-bridge';
import { OtherBalanceCausesList } from './other-balance-causes';

/**
 * Financial health's Wealth accumulation: what moved Net worth, where gross assets sit, then what is
 * behind Other balance changes.
 */
export function WealthSection({
  dimension,
  insights,
}: DimensionProps<WealthDimension>): ReactElement {
  const { netWorthBridge, otherBalanceCauses, grossAssets } = dimension;
  return (
    <DimensionSection dimension={dimension} insights={insights}>
      <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {netWorthBridge && <NetWorthBridgeChart bridge={netWorthBridge} />}
        {grossAssets && <GrossAssetsStrip assets={grossAssets} />}
        {otherBalanceCauses && <OtherBalanceCausesList traced={otherBalanceCauses} />}
      </div>
    </DimensionSection>
  );
}
