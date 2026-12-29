import { analyticsAccountsHref } from '@/lib/analytics/links';
import { addDays } from '@/lib/dates';
import { netWorthPeriodChange } from '../analytics/key-figure-change';
import { netWorthBridge, netWorthChangeIndicators } from './net-worth-change';
import { equityIndicator } from './equity';
import { grossAssetsIndicator, readGrossAssets } from './gross-assets';
import { netWorthIncludingPensionIndicator } from './net-worth-including-pension';
import { NET_WORTH_SIDES } from './balance-confidence';
import { otherBalanceCauses } from './other-balance-changes';
import type { DimensionResult, HealthReading } from './reading';
import { netWorthGrowthIndicator, netWorthIndicator, type NetWorthReading } from './net-worth';

/**
 * Financial health's Wealth accumulation: Net worth today and what moved it over the Period, read
 * off Analytics' Key figures, Profit and loss and Account balances Card, so the pages agree.
 */

/** Net worth at both ends of the Period, and its change, as Analytics' Key figures read them. */
async function readNetWorth(health: HealthReading): Promise<NetWorthReading> {
  const { reading, today, writeDate, dataStart } = health;
  const [card, trend, comparison, confidence] = await Promise.all([
    health.accountBalances,
    health.netWorthTrend,
    health.comparison,
    health.balanceConfidence(NET_WORTH_SIDES),
  ]);
  const start = addDays(reading.from, -1);
  const closing = trend.rowTotals.at(-1) ?? 0;
  return {
    from: reading.from,
    today,
    start,
    writeDate,
    dataStart: dataStart.accountData,
    opening: { amount: trend.rowTotals[0] ?? 0, href: analyticsAccountsHref(reading.page, start) },
    closing: { amount: closing, href: analyticsAccountsHref(reading.page, today) },
    change: netWorthPeriodChange(comparison, trend, closing),
    card,
    confidence,
  };
}

export async function wealth(health: HealthReading): Promise<DimensionResult<'wealth'>> {
  const [netWorth, statement] = await Promise.all([readNetWorth(health), health.profitAndLoss]);
  const [pension, changes, causes, grossAssets, equity] = await Promise.all([
    netWorthIncludingPensionIndicator(health, netWorth),
    netWorthChangeIndicators(health, netWorth, statement),
    otherBalanceCauses(health, statement),
    readGrossAssets(health),
    equityIndicator(health),
  ]);
  return {
    keyIndicatorId: 'netWorthChange',
    indicators: [
      netWorthIndicator(netWorth),
      ...(pension ? [pension] : []),
      netWorthGrowthIndicator(netWorth),
      ...changes,
      await grossAssetsIndicator(health, grossAssets),
      ...(equity ? [equity] : []),
    ],
    netWorthBridge: netWorthBridge(netWorth, statement),
    otherBalanceCauses: causes,
    grossAssets,
  };
}
