import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { archiveAccount, createAccount, type Account, type AccountInput } from '../accounts';
import { createBank } from '../banks';
import {
  createHolder,
  createLifePolicy,
  createPensionAsset,
  getPensionSummary,
  recordLifePolicyValue,
  recordPensionAssetValue,
  type Holder,
} from '.';

const t = setupTestDatabase();
const TODAY = '2026-12-15';

/** Creates 3a Accounts (or, by `overrides`, others) at one Bank. */
async function atBank(): Promise<
  (name: string, openingBalanceMinor: number, overrides?: Partial<AccountInput>) => Promise<Account>
> {
  const bank = await createBank(t.ctx, { name: 'VIAC' });
  return (name, openingBalanceMinor, overrides = {}) =>
    createAccount(t.ctx, {
      bankId: bank.id,
      name,
      currency: 'CHF',
      kind: '3a',
      openingBalanceMinor,
      ...overrides,
    });
}

describe("the Pension page's summary", () => {
  it('has nothing to list before a Holder or a 3a Account exists', async () => {
    const account = await atBank();
    await account('Savings', 500, { kind: 'savings' });

    expect(await getPensionSummary(t.ctx, { date: TODAY })).toEqual({
      date: TODAY,
      holders: [],
      withoutHolder: null,
    });
  });

  it("lists each Holder's 3a Accounts with their total, and the others under no Holder", async () => {
    const account = await atBank();
    const paul = await createHolder(t.ctx, { name: 'Paul' });
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    const one = await account('One', 1_000_00, { holderId: anna.id });
    const two = await account('Two', 250_50, { holderId: anna.id });
    const orphan = await account('Orphan', 70_00);
    await account('Current', 9_000_00, { kind: 'current' });

    const row = ({ id, name }: Account, valueMinor: number) => ({
      id,
      name,
      bankName: 'VIAC',
      currency: 'CHF',
      balanceMinor: valueMinor,
      valueMinor,
    });
    expect(await getPensionSummary(t.ctx, { date: TODAY })).toEqual({
      date: TODAY,
      holders: [
        {
          id: anna.id,
          name: 'Anna',
          accounts: [row(one, 1_000_00), row(two, 250_50)],
          pensionAssets: [],
          lifePolicies: [],
          totalMinor: 1_250_50,
          isPartial: false,
        },
        {
          id: paul.id,
          name: 'Paul',
          accounts: [],
          pensionAssets: [],
          lifePolicies: [],
          totalMinor: 0,
          isPartial: false,
        },
      ],
      withoutHolder: { accounts: [row(orphan, 70_00)], totalMinor: 70_00, isPartial: false },
    });
  });

  it("lists each Holder's Pension assets and counts their value on the date in its total", async () => {
    const account = await atBank();
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    const paul = await createHolder(t.ctx, { name: 'Paul' });
    await account('Pillar', 100_00, { holderId: anna.id });
    const asset = async (holder: Holder, name: string, values: Record<string, number>) => {
      const { id } = await createPensionAsset(t.ctx, {
        name,
        holderId: holder.id,
        type: 'pension_fund',
      });
      for (const [date, amountMinor] of Object.entries(values)) {
        await recordPensionAssetValue(t.ctx, id, { date, amountMinor });
      }
    };
    await asset(anna, 'Fund', { '2024-12-31': 4_000_00, '2025-12-31': 5_000_00 });
    await asset(anna, 'Left job', { '2024-12-31': 900_00, '2025-06-30': 0 });
    await asset(paul, 'Not valued', {});

    const { holders } = await getPensionSummary(t.ctx, { date: TODAY });

    expect(holders).toMatchObject([
      {
        name: 'Anna',
        accounts: [{ name: 'Pillar' }],
        pensionAssets: [
          { name: 'Fund', valueMinor: 5_000_00, valueDate: '2025-12-31', isClosed: false },
          { name: 'Left job', valueMinor: 0, valueDate: '2025-06-30', isClosed: true },
        ],
        totalMinor: 5_100_00,
      },
      {
        name: 'Paul',
        accounts: [],
        pensionAssets: [{ name: 'Not valued', valueMinor: 0, valueDate: null }],
        totalMinor: 0,
      },
    ]);
  });

  it("lists each Holder's Life policies and counts their value on the date in its total", async () => {
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    const paul = await createHolder(t.ctx, { name: 'Paul' });
    const fund = await createPensionAsset(t.ctx, {
      name: 'Fund',
      holderId: anna.id,
      type: 'pension_fund',
    });
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2025-12-31', amountMinor: 4_000_00 });
    const policy = async (holder: Holder, name: string, values: Record<string, number>) => {
      const { id } = await createLifePolicy(t.ctx, {
        name,
        holderId: holder.id,
        isTiedTo3a: false,
      });
      for (const [date, amountMinor] of Object.entries(values)) {
        await recordLifePolicyValue(t.ctx, id, { date, amountMinor });
      }
    };
    await policy(anna, 'Kept', { '2024-12-31': 200_00, '2025-12-31': 300_00 });
    await policy(anna, 'Surrendered', { '2024-12-31': 900_00, '2025-06-30': 0 });
    await policy(paul, 'Free', { '2025-12-31': 50_00 });

    const { holders } = await getPensionSummary(t.ctx, { date: TODAY });

    expect(holders).toMatchObject([
      {
        name: 'Anna',
        pensionAssets: [{ name: 'Fund' }],
        lifePolicies: [
          { name: 'Kept', valueMinor: 300_00, valueDate: '2025-12-31', isClosed: false },
          { name: 'Surrendered', valueMinor: 0, isClosed: true },
        ],
        totalMinor: 4_300_00,
      },
      { name: 'Paul', pensionAssets: [], lifePolicies: [{ name: 'Free' }], totalMinor: 50_00 },
    ]);
  });

  it('leaves out an archived 3a Account once it is empty, as Net worth does', async () => {
    const account = await atBank();
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    const empty = await account('Empty', 0, { holderId: anna.id });
    const held = await account('Held', 400, { holderId: anna.id });
    await archiveAccount(t.ctx, empty.id);
    await archiveAccount(t.ctx, held.id);

    const { holders } = await getPensionSummary(t.ctx, { date: TODAY });

    expect(holders).toMatchObject([{ accounts: [{ name: 'Held' }], totalMinor: 400 }]);
  });

  it('marks a total partial when a balance has no FX rate, and leaves that balance out', async () => {
    const account = await atBank();
    await account('Francs', 300);
    await account('Euros', 900, { currency: 'EUR' });
    await account('Empty euros', 0, { currency: 'EUR' });

    const { withoutHolder } = await getPensionSummary(t.ctx, { date: TODAY });

    expect(withoutHolder).toMatchObject({
      accounts: [
        { name: 'Empty euros', valueMinor: 0 },
        { name: 'Euros', balanceMinor: 900, valueMinor: null },
        { name: 'Francs', valueMinor: 300 },
      ],
      totalMinor: 300,
      isPartial: true,
    });
  });

  it('refuses a date that is none', async () => {
    await expect(getPensionSummary(t.ctx, { date: 'soon' })).rejects.toMatchObject({
      code: 'validation',
    });
  });
});
