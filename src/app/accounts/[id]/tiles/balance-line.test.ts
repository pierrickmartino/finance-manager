import { describe, expect, test } from 'vitest';
import type { LedgerRow } from '@/server/services/accounts/ledger';
import { balanceLine, dailyBalances, LINE_POINTS } from './balance-line';

const opened = (date: string, balanceAfterMinor: number): LedgerRow => ({
  kind: 'accountOpening',
  date,
  amountMinor: 0,
  balanceAfterMinor,
});

describe('dailyBalances', () => {
  test("carries each day's last balance to the days without rows", () => {
    const balances = dailyBalances({
      opening: { date: '2025-02-27', balanceMinor: 100 },
      closing: { date: '2025-03-02', balanceMinor: 50 },
      rows: [opened('2025-02-28', 80), opened('2025-02-28', 50)],
    });
    expect(balances).toEqual([100, 50, 50, 50]);
  });
});

describe('balanceLine', () => {
  const pointsOf = (path: string) => path.slice(1).split('L').length;

  test('draws as many points for a short Period as for a long one', () => {
    expect(pointsOf(balanceLine([1, 2]).line)).toBe(LINE_POINTS);
    expect(pointsOf(balanceLine(Array.from({ length: 900 }, (_, i) => i)).line)).toBe(LINE_POINTS);
  });

  test('keeps zero on the scale: at the foot above it, at the top below it', () => {
    expect(balanceLine([500, 1000]).area).toMatch(/L1000 196\.0L0 196\.0Z$/);
    expect(balanceLine([-500, -1000]).area).toMatch(/L1000 4\.0L0 4\.0Z$/);
  });

  test('draws an Account that never held anything', () => {
    expect(balanceLine([0]).line).not.toContain('NaN');
  });
});
