import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount, seedClassified } from '@test/support/analytics';
import { MONTHLY, QUARTERLY, YEARLY } from '@test/support/periods';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { archiveAccount, createAccount } from '@/server/services/accounts';
import { createBank, updateBankWebsite } from '@/server/services/banks';
import { createRealEstate, recordValuation } from '@/server/services/real-estate';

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
    expect(card.liquidAssets).toEqual({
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
    expect(card.locked.items).toEqual([]);
    expect(card.debt.items).toEqual([]);
    expect(card.realEstate.items).toEqual([]);
    expect(card.net).toEqual({
      total: 118_800,
      href: '/banks',
      accountCount: 2,
      realEstateCount: 0,
      lifePolicyCount: 0,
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
    expect(card.liquidAssets).toMatchObject({
      type: 'bankStrip',
      items: [
        {
          key: savings.bankId,
          name: 'Bank Savings',
          value: 5_000,
          share: 1,
          logoUrl: '/api/logos/ubs.com',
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

    expect(month.liquidAssets.items).toHaveLength(2);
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
    expect(card.liquidAssets).toMatchObject({
      type: 'bankStrip',
      total: 5_000,
      items: [
        { name: 'Bank UBS', value: 5_000, share: 1 },
        { name: 'Bank CA', value: null, share: 0 },
      ],
    });
  });

  it('splits loan Accounts into Debt, each side with its subtotal, and nets the two', async () => {
    fixToday('2025-03-20');
    const ubs = await seedAccount(t.ctx, 'UBS');
    const mortgage = await createAccount(t.ctx, {
      bankId: ubs.bankId,
      name: 'Mortgage',
      currency: 'CHF',
      kind: 'loan',
      openingBalanceMinor: -50_000_00,
    });
    const other = await createBank(t.ctx, { name: 'Bank Raiffeisen' });
    await createAccount(t.ctx, {
      bankId: other.id,
      name: 'SARON',
      currency: 'CHF',
      kind: 'loan',
      openingBalanceMinor: -20_000_00,
    });
    await seedClassified(t.ctx, ubs, [{ bookingDate: '2025-03-01', amountMinor: 3_000_00 }]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    // UBS holds a current Account and a loan: it stands on both sides, each with its own.
    expect(card.liquidAssets).toMatchObject({
      items: [{ key: ubs.bankId, value: 3_000_00, share: 1, accountCount: 1 }],
      total: 3_000_00,
      accountCount: 1,
    });
    expect(card.debt).toMatchObject({
      items: [
        { key: mortgage.bankId, value: -50_000_00, share: 50 / 70, accountCount: 1 },
        { key: other.id, value: -20_000_00, share: 20 / 70, accountCount: 1 },
      ],
      total: -70_000_00,
      accountCount: 2,
    });
    expect(card.net).toEqual({
      total: -67_000_00,
      href: '/banks',
      accountCount: 3,
      realEstateCount: 0,
      lifePolicyCount: 0,
    });
    expect(card.isEmpty).toBe(false);
  });

  it('stands 3a Accounts under Locked, out of Liquid assets, with Net worth counting both', async () => {
    fixToday('2025-03-20');
    const ubs = await seedAccount(t.ctx, 'UBS');
    await createAccount(t.ctx, {
      bankId: ubs.bankId,
      name: 'Pillar 3a',
      currency: 'CHF',
      kind: '3a',
      openingBalanceMinor: 30_000_00,
    });
    const viac = await createBank(t.ctx, { name: 'Bank VIAC' });
    await createAccount(t.ctx, {
      bankId: viac.id,
      name: '3a fund',
      currency: 'CHF',
      kind: '3a',
      openingBalanceMinor: 10_000_00,
    });
    await createAccount(t.ctx, {
      bankId: ubs.bankId,
      name: 'Mortgage',
      currency: 'CHF',
      kind: 'loan',
      openingBalanceMinor: -400_000_00,
    });
    await seedClassified(t.ctx, ubs, [{ bookingDate: '2025-03-01', amountMinor: 5_000_00 }]);
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2024-01-01', amountMinor: 600_000_00 });

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    // UBS holds a current Account, a 3a and a loan: it stands in each part with its own.
    expect(card.liquidAssets).toMatchObject({
      items: [{ key: ubs.bankId, value: 5_000_00, share: 1, accountCount: 1 }],
      total: 5_000_00,
      accountCount: 1,
    });
    expect(card.locked).toMatchObject({
      type: 'bankStrip',
      items: [
        { key: ubs.bankId, value: 30_000_00, share: 0.75, accountCount: 1 },
        { key: viac.id, value: 10_000_00, share: 0.25, accountCount: 1 },
      ],
      total: 40_000_00,
      accountCount: 2,
    });
    // 5'000 + 40'000 + 600'000 - 400'000.
    expect(card.realEstate.total).toBe(600_000_00);
    expect(card.debt.total).toBe(-400_000_00);
    expect(card.net).toEqual({
      total: 245_000_00,
      href: '/banks',
      accountCount: 4,
      realEstateCount: 1,
      lifePolicyCount: 0,
    });
  });

  it('is empty with no Accounts yet', async () => {
    fixToday('2025-03-20');

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.liquidAssets.items).toEqual([]);
    expect(card.locked.items).toEqual([]);
    expect(card.debt.items).toEqual([]);
    expect(card.realEstate.items).toEqual([]);
    expect(card.net.total).toBeNull();
    expect(card.isEmpty).toBe(true);
  });

  it('lists each Real Estate worth more than zero today, largest first, and adds it to Net worth', async () => {
    fixToday('2025-03-20');
    const ubs = await seedAccount(t.ctx, 'UBS');
    await createAccount(t.ctx, {
      bankId: ubs.bankId,
      name: 'Mortgage',
      currency: 'CHF',
      kind: 'loan',
      openingBalanceMinor: -400_000_00,
    });
    await seedClassified(t.ctx, ubs, [{ bookingDate: '2025-03-01', amountMinor: 10_000_00 }]);
    const flat = await createRealEstate(t.ctx, { name: 'Flat' });
    await recordValuation(t.ctx, flat.id, { date: '2024-01-01', amountMinor: 300_000_00 });
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2023-01-01', amountMinor: 500_000_00 });
    await recordValuation(t.ctx, house.id, { date: '2025-03-20', amountMinor: 600_000_00 });
    const sold = await createRealEstate(t.ctx, { name: 'Chalet' });
    await recordValuation(t.ctx, sold.id, { date: '2020-01-01', amountMinor: 200_000_00 });
    await recordValuation(t.ctx, sold.id, { date: '2024-06-30', amountMinor: 0 });
    const later = await createRealEstate(t.ctx, { name: 'Plot' });
    await recordValuation(t.ctx, later.id, { date: '2025-03-21', amountMinor: 100_000_00 });

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    // The sold Chalet is worth zero and the Plot has no Valuation yet: neither is shown.
    expect(card.realEstate).toEqual({
      type: 'realEstateStrip',
      items: [
        {
          key: house.id,
          name: 'House',
          value: 600_000_00,
          share: 600 / 900,
          href: `/mortgages/real-estate/${house.id}`,
        },
        {
          key: flat.id,
          name: 'Flat',
          value: 300_000_00,
          share: 300 / 900,
          href: `/mortgages/real-estate/${flat.id}`,
        },
      ],
      total: 900_000_00,
      totalHref: '/mortgages#real-estate',
    });
    // Liquid assets, Real Estate and Debt make Net worth.
    expect(card.net).toEqual({
      total: 510_000_00,
      href: '/banks',
      accountCount: 2,
      realEstateCount: 2,
      lifePolicyCount: 0,
    });
  });

  it('draws a Real Estate alone, with no Account yet', async () => {
    fixToday('2025-03-20');
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-01-01', amountMinor: 500_000_00 });

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.isEmpty).toBe(false);
    expect(card.liquidAssets.items).toEqual([]);
    expect(card.realEstate.total).toBe(500_000_00);
    expect(card.net).toMatchObject({ total: 500_000_00, accountCount: 0, realEstateCount: 1 });
  });
});

describe('Life policies on the Account balances Card', () => {
  it('stand under Locked when tied to 3a, else under Liquid assets, among the Banks by size', async () => {
    fixToday('2025-03-20');
    const ubs = await seedAccount(t.ctx, 'UBS');
    await createAccount(t.ctx, {
      bankId: ubs.bankId,
      name: 'Pillar 3a',
      currency: 'CHF',
      kind: '3a',
      openingBalanceMinor: 30_000_00,
    });
    await seedClassified(t.ctx, ubs, [{ bookingDate: '2025-03-01', amountMinor: 5_000_00 }]);
    const free = await seedLifePolicy(t.ctx, 'Free', false, [
      ['2023-12-31', 12_000_00],
      ['2024-12-31', 15_000_00],
      ['2025-03-21', 99_000_00],
    ]);
    const tied = await seedLifePolicy(t.ctx, 'Tied', true, [['2024-12-31', 10_000_00]]);
    await seedLifePolicy(t.ctx, 'Unvalued', false, []);
    await seedLifePolicy(t.ctx, 'Closed', true, [
      ['2023-12-31', 8_000_00],
      ['2024-12-31', 0],
    ]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.liquidAssets).toMatchObject({
      items: [
        {
          key: free.id,
          name: 'Free',
          value: 15_000_00,
          share: 0.75,
          href: `/accounts/pension/life-policies/${free.id}`,
        },
        { key: ubs.bankId, value: 5_000_00, share: 0.25, accountCount: 1 },
      ],
      total: 20_000_00,
      // A Life policy is no Account.
      accountCount: 1,
    });
    expect(card.locked).toMatchObject({
      items: [
        { key: ubs.bankId, value: 30_000_00, share: 0.75, accountCount: 1 },
        { key: tied.id, name: 'Tied', value: 10_000_00, share: 0.25 },
      ],
      total: 40_000_00,
      accountCount: 1,
    });
    expect(card.net).toEqual({
      total: 60_000_00,
      href: '/banks',
      accountCount: 2,
      realEstateCount: 0,
      lifePolicyCount: 2,
    });
  });

  it('draw the Card alone, with no Account yet', async () => {
    fixToday('2025-03-20');
    await seedLifePolicy(t.ctx, 'Tied', true, [['2024-12-31', 10_000_00]]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.isEmpty).toBe(false);
    expect(card.liquidAssets.items).toEqual([]);
    expect(card.locked.total).toBe(10_000_00);
    expect(card.net.total).toBe(10_000_00);
  });

  it('count once in Net worth including pension', async () => {
    fixToday('2025-03-20');
    await dataset();
    await seedLifePolicy(t.ctx, 'Free', false, [['2024-12-31', 40_000]]);
    await seedLifePolicy(t.ctx, 'Tied', true, [['2024-12-31', 20_000]]);
    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 500_000]]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    // 1'188.00 on the Accounts, 600.00 of Life policies, then the 5'000.00 fund.
    expect(card.net.total).toBe(178_800);
    expect(card.pension?.netWorthIncludingPensionMinor).toBe(678_800);
    expect(card.pension?.assetsMinor).toBe(500_000);
  });
});

describe('Net worth including pension', () => {
  it("adds every Pension asset's value today to Net worth, which stays as it was", async () => {
    fixToday('2025-03-20');
    await dataset();
    await seedPensionAsset(t.ctx, 'Fund', [
      ['2023-12-31', 400_000],
      ['2024-12-31', 500_000],
      ['2025-03-21', 900_000],
    ]);
    await seedPensionAsset(t.ctx, 'Vested', [['2024-12-31', 70_000]]);
    await seedPensionAsset(t.ctx, 'Closed', [
      ['2023-12-31', 30_000],
      ['2024-12-31', 0],
    ]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.net.total).toBe(118_800);
    expect(card.pension).toEqual({
      assetsMinor: 570_000,
      netWorthIncludingPensionMinor: 688_800,
      href: '/accounts/pension',
    });
  });

  it('is left out when no Pension asset is worth more than zero', async () => {
    fixToday('2025-03-20');
    await dataset();
    await seedPensionAsset(t.ctx, 'Unvalued', []);
    await seedPensionAsset(t.ctx, 'Closed', [
      ['2023-12-31', 30_000],
      ['2024-12-31', 0],
    ]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.pension).toBeNull();
  });

  it('shows even with nothing else recorded, on a Net worth of zero', async () => {
    fixToday('2025-03-20');
    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 500_000]]);

    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(card.isEmpty).toBe(false);
    expect(card.net.total).toBe(0);
    expect(card.pension?.netWorthIncludingPensionMinor).toBe(500_000);
  });
});
