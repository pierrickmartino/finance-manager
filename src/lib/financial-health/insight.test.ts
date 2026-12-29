import { expect, it } from 'vitest';
import type { DimensionId } from './indicator';
import { dimensionInsights, type FinancialInsight, leadingInsights } from './insight';

const insight = (rule: number, dimension: DimensionId): FinancialInsight => ({
  rule: `FH-00${rule}`,
  dimension,
  title: `Rule ${rule}`,
  message: [],
  assessment: 'neutral',
  confidence: { level: 'complete', reasons: [] },
  indicatorIds: [],
  condition: [],
  assumptions: [],
  links: [],
  chfAtStake: 0,
  causes: [],
});

it('leads with the first five Financial insights and leaves the others to their dimension', () => {
  const insights = [
    insight(6, 'debt'),
    insight(2, 'wealth'),
    insight(3, 'wealth'),
    insight(4, 'wealth'),
    insight(5, 'wealth'),
    insight(1, 'debt'),
    insight(7, 'wealth'),
    insight(8, 'debt'),
  ];
  const rules = (told: readonly FinancialInsight[]) => told.map(({ rule }) => rule);

  expect(rules(leadingInsights({ insights }))).toEqual([
    'FH-006',
    'FH-002',
    'FH-003',
    'FH-004',
    'FH-005',
  ]);
  expect(rules(dimensionInsights({ insights }, 'debt'))).toEqual(['FH-001', 'FH-008']);
  expect(rules(dimensionInsights({ insights }, 'wealth'))).toEqual(['FH-007']);
  expect(dimensionInsights({ insights }, 'profitability')).toEqual([]);
});
