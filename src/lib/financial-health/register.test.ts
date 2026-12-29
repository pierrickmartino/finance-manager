import { describe, expect, it } from 'vitest';
import type { DataConfidence, DimensionId, FinancialHealth, FinancialIndicator } from './indicator';
import type { FinancialInsight, RuleId } from './insight';
import { firstRowId, isRowIn, type RegisterGroup, registerOf } from './register';

const COMPLETE: DataConfidence = { level: 'complete', reasons: [] };
const PARTIAL: DataConfidence = { level: 'partial', reasons: [{ text: 'A is Stale.' }] };

const indicator = (
  id: string,
  dimension: DimensionId,
  own: Partial<FinancialIndicator> = {},
): FinancialIndicator => ({
  id,
  dimension,
  label: id,
  description: '',
  value: { unit: 'percent', amount: 0.1 },
  reference: { kind: 'date', date: '2025-01-01' },
  earlier: null,
  change: null,
  comparisonNote: null,
  assessment: 'neutral',
  confidence: COMPLETE,
  calculation: { formula: '', inputs: [], limits: [] },
  href: null,
  links: [],
  ...own,
});

const insight = (
  rule: RuleId,
  dimension: DimensionId,
  own: Partial<FinancialInsight> = {},
): FinancialInsight => ({
  rule,
  dimension,
  title: `Title ${rule}`,
  message: [],
  assessment: 'neutral',
  confidence: COMPLETE,
  indicatorIds: [],
  condition: [],
  assumptions: [],
  links: [],
  chfAtStake: 0,
  causes: [],
  ...own,
});

const dimension = (id: DimensionId, indicators: readonly FinancialIndicator[]) =>
  ({ id, label: `Label ${id}`, indicators }) as unknown as FinancialHealth['dimensions'][number];

const health = (
  dimensions: FinancialHealth['dimensions'],
  insights: readonly FinancialInsight[] = [],
) => ({ dimensions, insights });

const idsOf = (groups: readonly RegisterGroup[]) =>
  groups.map(({ dimension: { id }, rows }) => [id, rows.map((row) => row.id)]);

describe('registerOf', () => {
  it('groups every indicator by dimension, leaving out a dimension with nothing to show', () => {
    const groups = registerOf(
      health([
        dimension('profitability', [
          indicator('profit', 'profitability'),
          indicator('profitRate', 'profitability'),
        ]),
        dimension('debt', []),
      ]),
    );

    expect(idsOf(groups)).toEqual([['profitability', ['profit', 'profitRate']]]);
  });

  it('gives each indicator the insights resting on it, the most important first', () => {
    const [group] = registerOf(
      health(
        [dimension('debt', [indicator('a', 'debt'), indicator('b', 'debt')])],
        [
          insight('FH-009', 'debt', { indicatorIds: ['a', 'b'] }),
          insight('FH-002', 'debt', { indicatorIds: ['a'] }),
        ],
      ),
    );

    expect(group!.rows.map(({ told }) => told.map((one) => one.insight.rule))).toEqual([
      ['FH-009', 'FH-002'],
      ['FH-009'],
    ]);
  });

  it('tells a cause on the indicator it rests on, naming the insight it is part of', () => {
    const cause = insight('FH-005', 'spendingStructure', { indicatorIds: ['expenseGrowth'] });
    const groups = registerOf(
      health(
        [
          dimension('profitability', [indicator('profitRate', 'profitability')]),
          dimension('spendingStructure', [indicator('expenseGrowth', 'spendingStructure')]),
        ],
        [insight('FH-003', 'profitability', { indicatorIds: ['profitRate'], causes: [cause] })],
      ),
    );

    expect(groups[1]!.rows[0]!.told).toEqual([{ insight: cause, partOf: 'Title FH-003' }]);
  });

  it('gives an insight that rests on no indicator a row of its own, after the indicators', () => {
    const groups = registerOf(
      health(
        [dimension('spendingStructure', [indicator('expenseGrowth', 'spendingStructure')])],
        [insight('FH-014', 'spendingStructure')],
      ),
    );

    expect(idsOf(groups)).toEqual([['spendingStructure', ['expenseGrowth', 'FH-014']]]);
    expect(groups[0]!.rows[1]!.indicator).toBeNull();
  });
});

describe('isRowIn', () => {
  const [group] = registerOf(
    health(
      [
        dimension('debt', [
          indicator('plain', 'debt'),
          indicator('found', 'debt'),
          indicator('partial', 'debt', { confidence: PARTIAL }),
          indicator('partialChange', 'debt', {
            change: {
              unit: 'percent',
              amount: 0.1,
              percent: null,
              direction: 'up',
              isGood: null,
              label: 'vs 2024',
              href: null,
              confidence: PARTIAL,
            },
          }),
          indicator('unavailable', 'debt', {
            value: null,
            confidence: { level: 'unavailable', reasons: [] },
          }),
        ]),
      ],
      [
        insight('FH-001', 'debt', { indicatorIds: ['found'] }),
        insight('FH-014', 'debt', { confidence: PARTIAL }),
      ],
    ),
  );
  const idsIn = (filter: Parameters<typeof isRowIn>[1]) =>
    group!.rows.filter((row) => isRowIn(row, filter)).map(({ id }) => id);

  it('keeps every row, those with an insight, or those not Complete', () => {
    expect(idsIn('all')).toHaveLength(6);
    expect(idsIn('insights')).toEqual(['found', 'FH-014']);
    expect(idsIn('doubts')).toEqual(['partial', 'partialChange', 'unavailable', 'FH-014']);
  });
});

describe('firstRowId', () => {
  const dimensions = [
    dimension('profitability', [indicator('profit', 'profitability')]),
    dimension('debt', [indicator('ratio', 'debt')]),
  ];

  it('is the row telling the most important insight, wherever it stands', () => {
    const groups = registerOf(
      health(dimensions, [insight('FH-009', 'debt', { indicatorIds: ['ratio'] })]),
    );
    expect(firstRowId(groups, 'FH-009')).toBe('ratio');
  });

  it('is the first row without an insight, and none without a row', () => {
    expect(firstRowId(registerOf(health(dimensions)), undefined)).toBe('profit');
    expect(firstRowId([], undefined)).toBeNull();
  });
});
