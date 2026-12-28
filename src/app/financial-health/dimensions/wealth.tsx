import type { ReactElement } from 'react';
import { DimensionSection, type DimensionProps } from '../dimension-section';
import { GrossAssetsStrip } from './gross-assets-strip';
import { NetWorthBridgeChart } from './net-worth-bridge';

/** Financial health's Wealth accumulation: what moved Net worth, then where gross assets sit. */
export function WealthSection({ dimension }: DimensionProps): ReactElement {
  const { netWorthBridge, grossAssets } = dimension;
  return (
    <DimensionSection dimension={dimension}>
      <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {netWorthBridge && <NetWorthBridgeChart bridge={netWorthBridge} />}
        {grossAssets && <GrossAssetsStrip assets={grossAssets} />}
      </div>
    </DimensionSection>
  );
}
