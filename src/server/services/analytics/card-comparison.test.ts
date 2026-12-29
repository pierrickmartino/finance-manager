import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fixToday,
  loadSection,
  openDrill,
  seedAccount,
  seedClassified,
  seedEarlyStart,
} from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import type { Period } from '@/lib/analytics/period';
import type { CategoryGroupType } from '@/lib/categories';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';

/** The breakdowns' changes against the Comparison period (GLOSSARY). */

const t = setupTestDatabase();

/** Today is 20 May 2025: the Period's 30 days start on 21 April, the 30 before them on 22 March. */
const PERIOD: Period = { kind: 'custom', from: '2025-04-21' };
const NOW = '2025-05-05';
const EARLIER = '2025-04-05';

afterEach(() => {
  vi.useRealTimers();
});

/** Books a group's Categories, each `[now, earlier]` in minor units, 0 for nothing. */
async function book(
  account: Account,
  type: CategoryGroupType,
  amounts: Record<string, [now: number, earlier: number]>,
): Promise<void> {
  const group = await createCategoryGroup(t.ctx, { name: 'G', type });
  for (const [name, [now, earlier]] of Object.entries(amounts)) {
    const { id: categoryId } = await createCategory(t.ctx, { groupId: group.id, name });
    const rows = [
      { bookingDate: NOW, amountMinor: now, classify: { categoryId } },
      { bookingDate: EARLIER, amountMinor: earlier, classify: { categoryId } },
    ];
    await seedClassified(
      t.ctx,
      account,
      rows.filter(({ amountMinor }) => amountMinor !== 0),
    );
  }
}

async function household(): Promise<Account> {
  fixToday('2025-05-20');
  const account = await seedAccount(t.ctx, 'Main');
  await seedEarlyStart(t.ctx, account);
  return account;
}

describe('changes against the Comparison period', () => {
  it('counts more spending as bad, less as good, and Unclassified as neither', async () => {
    const account = await household();
    await book(account, 'expense', { Food: [-300, -200], Car: [-100, -400] });
    await seedClassified(t.ctx, account, [{ bookingDate: NOW, amountMinor: -50 }]);

    const { changes } = (await loadSection(t.ctx, PERIOD, 'spendingByCategory')).comparison;

    expect(changes!.period).toEqual({ from: '2025-03-22', to: '2025-04-20' });
    expect(changes!.parts).toEqual({
      'G › Food': { amount: 100, percent: 0.5, isGood: false },
      'G › Car': { amount: -300, percent: -0.75, isGood: true },
      Unclassified: { amount: 50, percent: null, isGood: null },
    });
    expect(changes!.total).toMatchObject({ amount: -150, percent: -0.25, isGood: true });
    // It opens both stretches: every one of the five Transactions.
    expect((await openDrill(t.ctx, changes!.total.href)).total).toBe(5);
  });

  it('adds up to the total, with "Other" and what has nothing now', async () => {
    const account = await household();
    await book(account, 'income', {
      A: [900, 100],
      B: [800, 800],
      C: [700, 0],
      D: [600, 0],
      E: [500, 0],
      F: [40, 10],
      H: [30, 90],
      Gone: [0, 250],
    });

    const card = await loadSection(t.ctx, PERIOD, 'incomeByCategory');
    const changes = card.comparison.changes!;

    expect(changes.parts['Other']).toMatchObject({ amount: -30, isGood: false });
    expect(changes.parts['G › F']).toMatchObject({ amount: 30, isGood: true });
    expect(changes.gone.parts.map(({ label }) => label)).toEqual(['G › Gone']);
    expect(changes.gone.change).toEqual({ amount: -250, percent: -1, isGood: false });
    const shown = card.slices.map(({ label }) => changes.parts[label]!.amount);
    const sum = shown.reduce((all, amount) => all + amount, changes.gone.change.amount);
    expect(sum).toBe(changes.total.amount);
  });

  it('tells each direction of Capital apart, neither good nor bad', async () => {
    const account = await household();
    await book(account, 'capital', { Flat: [-8_000, 5_000], Notary: [0, -700] });

    const changes = (await loadSection(t.ctx, PERIOD, 'capitalMovements')).comparison.changes!;

    expect(changes.out.total).toMatchObject({ amount: 7_300, isGood: null });
    expect(changes.out.gone.parts).toMatchObject([{ label: 'G › Notary' }]);
    expect(changes.in.gone).toMatchObject({
      parts: [{ label: 'G › Flat' }],
      change: { amount: -5_000 },
    });
    expect(changes.net).toMatchObject({ amount: -12_300, isGood: null });
  });

  it('says why nothing is compared when Transactions start too late', async () => {
    fixToday('2025-05-20');
    const account = await seedAccount(t.ctx, 'Main');
    await book(account, 'expense', { Food: [-300, 0] });

    const { comparison } = await loadSection(t.ctx, PERIOD, 'spendingByCategory');

    expect(comparison.changes).toBeNull();
    expect(comparison.note).toMatch(/^Not compared: Transactions start /);
  });

  it('does not compare with a stretch whose amounts have no FX rate', async () => {
    await household();
    const dollars = await seedAccount(t.ctx, 'Dollars', 'USD');
    await seedClassified(t.ctx, dollars, [{ bookingDate: EARLIER, amountMinor: 1_000 }]);

    const { comparison } = await loadSection(t.ctx, PERIOD, 'incomeByCategory');

    expect(comparison).toEqual({ changes: null, note: 'Not compared: no FX rate' });
  });
});
