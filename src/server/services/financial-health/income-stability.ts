import { analyticsCardHref } from '@/lib/analytics/links';
import {
  largestIncomeCategoryShareIndicator,
  loadLargestIncomeCategory,
} from './income-category-share';
import { incomeGrowthIndicator } from './income-growth';
import { monthlyIncome } from './monthly-income';
import type { DimensionResult, HealthReading } from './reading';

/**
 * Financial health's Income stability: where Income is heading, how much of it depends on one
 * Category, and its range from month to month. A Category's name is only ever written, never read
 * for what kind of Income it is.
 */
export async function incomeStability(health: HealthReading): Promise<DimensionResult> {
  const { ctx, reading } = health;
  const { from, to } = reading;
  const [{ rows, comparisonNote }, comparison, monthly, largest] = await Promise.all([
    health.profitAndLoss,
    health.comparison,
    health.monthly,
    loadLargestIncomeCategory(ctx, reading),
  ]);
  const [confidence, bothConfidence, monthlyConfidence] = await Promise.all([
    health.flowConfidence({ from, to }),
    health.flowConfidence({ from: comparison.period.from, to }),
    health.flowConfidence(monthly.dates),
  ]);
  const income = rows.find(({ id }) => id === 'income');
  if (!income) throw new Error('The Profit and loss has no "income" row');
  const { months, indicators } = monthlyIncome(monthly, monthlyConfidence);
  return {
    keyIndicatorId: 'incomeGrowth',
    indicators: [
      incomeGrowthIndicator({ income, comparison, comparisonNote, confidence: bothConfidence }),
      largestIncomeCategoryShareIndicator({ income, largest, reading, confidence }),
      ...indicators,
    ],
    monthlyIncome: months,
    incomeByCategoryHref: analyticsCardHref(reading.period, 'income-by-category'),
  };
}
