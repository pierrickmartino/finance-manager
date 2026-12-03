import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount, seedClassified } from '@test/support/analytics';
import { MONTHLY, QUARTERLY, YEARLY } from '@test/support/periods';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { archiveAccount, createAccount } from '@/server/services/accounts';
import { updateBankWebsite } from '@/server/services/banks';

/** Analytics' Account balances in CHF, a share Card grouped by Bank (spec #170). */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/**
 * Today is 20 March 2025. UBS (CHF) holds 1'000.00 after a salary and a purchase, and a
 * purchase booked tomorrow isn't counted yet. CA (EUR) holds EUR 200.00, at 0.94 today.
 */
async function dataset(): Promise<{ ubs: string; ca: string }> {
  const ubs = await seedAccount(t.ctx, 'UBS');
  const ca = await seedAccount(t.ctx, 'CA', 'EUR');
  await seedEurRates(t.ctx, [
    ['2025-01-10', '0.9000'],
    ['2025-03-20', '0.9400'],
  ]);
  await seedClassified(t.ctx, ubs, [
    { bookingDate: '2025-01-25', amountMinor: 120_000 },
    { bookingDate: '2025-03-05', amountMinor: -20_000 },
    { bookingDate: '2025-03-21', amountMinor: -50_000 },
  ]);
  await seedClassified(t.ctx, ca, [{ bookingDate: '2025-01-10', amountMinor: 20_000 }]);
  return { ubs: ubs.bankId, ca: ca.bankId };
}

describe('Account balances in CHF', () => {
  it("is a strip of each Bank's balance today, converted to CHF at today's rate", async () => {
    fixToday('2025-03-20');
    const { ubs, ca } = await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.name).toBe('Account balances in CHF');
    expect(card.unconvertedCount).toBe(0);
    expect(card.strip).toEqual({
      type: 'bankStrip',
      items: [
        {
          key: ubs,
          name: 'Bank UBS',
          value: 100_000,
          share: 100_000 / 118_800,
          href: `/banks?bank=${ubs}`,
          logoUrl: null,
          accountCount: 1,
        },
        {
          key: ca,
          name: 'Bank CA',
          value: 18_800,
          share: 18_800 / 118_800,
          href: `/banks?bank=${ca}`,
          logoUrl: null,
          accountCount: 1,
        },
      ],
      total: 118_800,
      totalHref: '/banks',
      accountCount: 2,
    });
  });

  it("adds up a Bank's Accounts, counts them, and shows its website's logo", async () => {
    fixToday('2025-03-20');
    const savings = await seedAccount(t.ctx, 'Savings');
    const current = await createAccount(t.ctx, {
      bankId: savings.bankId,
      name: 'Current',
      currency: 'CHF',
      kind: 'current',
      openingBalanceMinor: 0,
    });
    const archived = await createAccount(t.ctx, {
      bankId: savings.bankId,
      name: 'Old',
      currency: 'CHF',
      kind: 'current',
      openingBalanceMinor: 0,
    });
    await archiveAccount(t.ctx, archived.id);
    await updateBankWebsite(t.ctx, savings.bankId, { website: 'ubs.com' });
    await seedClassified(t.ctx, savings, [{ bookingDate: '2025-03-01', amountMinor: 3_000 }]);
    await seedClassified(t.ctx, current, [{ bookingDate: '2025-03-01', amountMinor: 2_000 }]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    // The archived Account holds nothing, so it isn't counted.
    expect(card.strip).toMatchObject({
      type: 'bankStrip',
      items: [
        {
          key: savings.bankId,
          name: 'Bank Savings',
          value: 5_000,
          share: 1,
          logoUrl: 'https://www.google.com/s2/favicons?domain=ubs.com&sz=64',
          accountCount: 2,
        },
      ],
      total: 5_000,
      accountCount: 2,
    });
  });

  it('is identical whatever the Period', async () => {
    fixToday('2025-03-20');
    await dataset();

    const year = await loadSection(t.ctx, YEARLY, 'accountBalances');
    const quarter = await loadSection(t.ctx, QUARTERLY, 'accountBalances');
    const month = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(month.strip.items).toHaveLength(2);
    expect(quarter).toEqual(month);
    expect(year).toEqual(month);
  });

  it('leaves an Account with no FX rate yet out of the total, and counts it', async () => {
    fixToday('2025-03-20');
    const ubs = await seedAccount(t.ctx, 'UBS');
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    await seedClassified(t.ctx, ubs, [{ bookingDate: '2025-03-01', amountMinor: 5_000 }]);
    await seedClassified(t.ctx, ca, [{ bookingDate: '2025-03-01', amountMinor: 7_000 }]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.unconvertedCount).toBe(1);
    // Every Bank stays listed, the one without a rate as "—", last.
    expect(card.strip).toMatchObject({
      type: 'bankStrip',
      total: 5_000,
      items: [
        { name: 'Bank UBS', value: 5_000, share: 1 },
        { name: 'Bank CA', value: null, share: 0 },
      ],
    });
  });

  it('is empty with no Accounts yet', async () => {
    fixToday('2025-03-20');

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.strip.items).toEqual([]);
    expect(card.strip.total).toBeNull();
    expect(card.isEmpty).toBe(true);
  });
});
