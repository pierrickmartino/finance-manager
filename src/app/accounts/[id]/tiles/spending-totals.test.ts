import { expect, test } from 'vitest';
import { categoryTotals, payeeTotals } from './spending-totals';

const line = (
  date: string,
  name: string,
  amountMinor: number,
  category: { id: string; name: string; group: string } | null = null,
) => ({
  transactionId: `${name}-${date}`,
  date,
  name,
  categoryId: category?.id ?? null,
  categoryName: category?.name ?? null,
  groupName: category?.group ?? null,
  amountMinor,
});

test('nets refunds, puts the most spent first and lists lines newest first', () => {
  const totals = payeeTotals([
    line('2025-01-01', 'Coop', -300),
    line('2025-01-02', 'Migros', -500),
    line('2025-01-03', 'Coop', -400),
    line('2025-01-04', 'Migros', 100),
  ]);
  expect(totals.map(({ name, minor }) => [name, minor])).toEqual([
    ['Coop', -700],
    ['Migros', -400],
  ]);
  expect(totals[0]!.lines.map(({ date }) => date)).toEqual(['2025-01-03', '2025-01-01']);
});

test('keeps Categories of one name apart, each with its group', () => {
  const totals = categoryTotals([
    line('2025-01-01', 'Axa', -300, { id: 'c1', name: 'Insurance', group: 'Housing' }),
    line('2025-01-02', 'Axa', -200, { id: 'c2', name: 'Insurance', group: 'Transport' }),
    line('2025-01-03', 'Coop', -100, { id: 'c3', name: 'Groceries', group: 'Living' }),
    line('2025-01-04', 'Kiosk', -50),
  ]);
  expect(totals.map(({ name, minor }) => [name, minor])).toEqual([
    ['Insurance (Housing)', -300],
    ['Insurance (Transport)', -200],
    ['Groceries', -100],
    ['Unclassified', -50],
  ]);
});
