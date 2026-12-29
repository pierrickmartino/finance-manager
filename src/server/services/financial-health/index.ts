import { analyticsDrillOrigin } from '@/lib/reporting/drill-origin';
import {
  type DateWriter,
  type Period,
  type PeriodPreset,
  presetDates,
  unpinnedPage,
} from '@/lib/analytics/period';
import {
  type FinancialHealth,
  HEALTH_DIMENSIONS,
  type HealthDimension,
} from '@/lib/financial-health/indicator';
import { accountBalances, loadHeldBalances } from '../analytics/account-balances';
import { type DataStart, loadDataStart } from '../analytics/data-start';
import { loadComparison } from '../analytics/key-figure-change';
import { netWorthTrend } from '../analytics/net-worth';
import { profitAndLoss } from '../analytics/profit-and-loss';
import { type AnalyticsReading, readingOf } from '../analytics/reading';
import { checkCompleteness } from '../completeness';
import type { ServiceContext } from '../context';
import { swissToday } from '../fx/dates';
import { listMortgagesOverview } from '../mortgages';
import { balanceConfidence } from './balance-confidence';
import { debt } from './debt';
import { flowConfidence } from './flow-confidence';
import { incomeStability } from './income-stability';
import { withInsights } from './insights';
import { liquidity } from './liquidity';
import { loadMonthly } from './monthly';
import { BY_NAME, type Naming } from './naming';
import { profitability } from './profitability';
import type { DimensionLoaders, HealthReading } from './reading';
import { spendingStructure } from './spending-structure';
import { THRESHOLDS_VERSION } from './thresholds';
import { leadingBackTo } from './way-back';
import { wealth } from './wealth';

/**
 * The Financial health service (GLOSSARY, ADR-0062): one entry point, `loadFinancialHealth`, which
 * the page and the Critique prompt both read. It interprets the figures of the Analytics service
 * and adds no accounting of its own. Each dimension is its own module (`./<dimension>.ts`) with
 * its own test file, returning indicators to one contract (src/lib/financial-health/indicator.ts).
 */

const DIMENSIONS: DimensionLoaders = {
  profitability,
  liquidity,
  incomeStability,
  spendingStructure,
  debt,
  wealth,
};

export interface FinancialHealthView {
  /** Today's Swiss date. */
  today: string;
  /** Each preset's dates, for the header to say at once when one is picked. */
  presetDates: Record<PeriodPreset, string>;
  /** The Period resolved on today, cut to the data. */
  reading: AnalyticsReading;
  /** Started but not awaited, so the page can stream it in; null with no Transactions. */
  health: Promise<FinancialHealth> | null;
}

function startReading(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  dataStart: DataStart,
  { naming, writeDate }: { naming: Naming; writeDate?: DateWriter },
): HealthReading {
  const heldBalances = loadHeldBalances(ctx, reading.to);
  const comparison = loadComparison(ctx, reading, dataStart, writeDate);
  const trend = netWorthTrend(ctx, reading, writeDate);
  const completeness = checkCompleteness(ctx, { today: reading.to });
  return {
    ctx,
    today: reading.to,
    reading,
    writeDate,
    naming,
    dataStart,
    accountBalances: accountBalances(ctx, reading.to, heldBalances),
    heldBalances,
    mortgages: listMortgagesOverview(ctx, { date: reading.to }),
    comparison,
    netWorthTrend: trend,
    profitAndLoss: profitAndLoss(ctx, reading, { comparison, trend }),
    monthly: loadMonthly(ctx, reading),
    flowConfidence: flowConfidence(ctx, completeness, { naming, writeDate }),
    balanceConfidence: balanceConfidence(ctx, {
      today: reading.to,
      held: heldBalances,
      completeness,
      naming,
      writeDate,
    }),
  };
}

async function workOut(health: HealthReading): Promise<FinancialHealth> {
  const dimensions = await Promise.all(
    HEALTH_DIMENSIONS.map(async ({ id, label }) => {
      const result = await DIMENSIONS[id](health);
      const indicators = result.indicators.map((indicator) => ({ ...indicator, dimension: id }));
      // `DimensionLoaders` types each result by its `id`, which a lookup by one of several loses.
      return { ...result, id, label, indicators } as HealthDimension;
    }),
  );
  return leadingBackTo(
    { ...withInsights(dimensions), thresholdsVersion: THRESHOLDS_VERSION },
    analyticsDrillOrigin(health.reading.page),
  );
}

/**
 * Financial health over a Period, cut to the data as Analytics' is (`readingOf`). Every Drill-down
 * leads back to the page with its Period. Its texts name Accounts and the rest unless `naming` says
 * otherwise; Other balance changes' causes (`accountName`) always do.
 */
export async function loadFinancialHealth(
  ctx: ServiceContext,
  period: Period,
  writeDate?: DateWriter,
  naming: Naming = BY_NAME,
): Promise<FinancialHealthView> {
  const today = swissToday();
  const dataStart = await loadDataStart(ctx);
  const resolved = readingOf(period, today, dataStart.firstTransaction);
  const reading: AnalyticsReading = {
    ...resolved,
    page: { ...unpinnedPage(resolved.period), readOn: 'financialHealth' },
  };
  return {
    today,
    presetDates: presetDates(today, dataStart.firstTransaction, writeDate),
    reading,
    health:
      dataStart.firstTransaction === null
        ? null
        : workOut(startReading(ctx, reading, dataStart, { naming, writeDate })),
  };
}
