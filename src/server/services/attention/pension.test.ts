import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import {
  createHolder,
  createLifePolicy,
  createPensionAsset,
  deletePensionAssetValue,
  recordLifePolicyValue,
  recordPensionAssetValue,
} from '../pension';
import { listAttentionItems, markAttentionSeen, type AttentionItem } from '.';

const t = setupTestDatabase();

const TODAY = '2026-12-15';
const FIFTEEN_MONTHS_AGO = '2025-09-15';
const A_DAY_OLDER = '2025-09-14';

/** A Pension asset of its own Holder, with its values as [date, amount in minor units]. */
async function seedPensionAsset(name: string, ...values: [string, number][]): Promise<string> {
  const holder = await createHolder(t.ctx, { name: `${name} holder` });
  const asset = await createPensionAsset(t.ctx, {
    name,
    holderId: holder.id,
    type: 'pension_fund',
  });
  for (const [date, amountMinor] of values) {
    await recordPensionAssetValue(t.ctx, asset.id, { date, amountMinor });
  }
  return asset.id;
}

/** A Life policy of its own Holder, with its values as [date, amount in minor units]. */
async function seedLifePolicy(name: string, ...values: [string, number][]): Promise<string> {
  const holder = await createHolder(t.ctx, { name: `${name} holder` });
  const policy = await createLifePolicy(t.ctx, { name, holderId: holder.id, isTiedTo3a: true });
  for (const [date, amountMinor] of values) {
    await recordLifePolicyValue(t.ctx, policy.id, { date, amountMinor });
  }
  return policy.id;
}

type OldValueItem = Extract<AttentionItem, { kind: 'old-value' }>;

/** The old value items listed on `today`, without the other kinds. */
async function oldValueItems(today: string = TODAY): Promise<OldValueItem[]> {
  const items = await listAttentionItems(t.ctx, { today });
  return items.filter((item): item is OldValueItem => item.kind === 'old-value');
}

describe('Old value item', () => {
  it('lists a Pension asset whose last value is a day more than 15 months old, linking to it', async () => {
    const id = await seedPensionAsset('Fund', ['2024-12-31', 9_000_000], [A_DAY_OLDER, 10_000_000]);

    expect(await oldValueItems()).toEqual([
      {
        kind: 'old-value',
        subject: id,
        assetName: 'Fund',
        valueDate: A_DAY_OLDER,
        href: `/accounts/pension/assets/${id}`,
        tone: 'warning',
        key: JSON.stringify(['old-value', id]),
        unread: true,
      },
    ]);
  });

  it('lists a Life policy whose last value is a day more than 15 months old, linking to it', async () => {
    const id = await seedLifePolicy('Policy', [A_DAY_OLDER, 2_000_000]);

    expect(await oldValueItems()).toEqual([
      {
        kind: 'old-value',
        subject: id,
        assetName: 'Policy',
        valueDate: A_DAY_OLDER,
        href: `/accounts/pension/life-policies/${id}`,
        tone: 'warning',
        key: JSON.stringify(['old-value', id]),
        unread: true,
      },
    ]);
  });

  it('lists nothing when the last value is exactly 15 months old', async () => {
    await seedPensionAsset('Fund', [FIFTEEN_MONTHS_AGO, 10_000_000]);
    await seedLifePolicy('Policy', [FIFTEEN_MONTHS_AGO, 2_000_000]);

    expect(await oldValueItems()).toEqual([]);
  });

  it.each([
    // 15 months after 28 February is 28 May; 30 November has no such day in February.
    { valueDate: '2025-02-28', exactly: '2026-05-28', dayMore: '2026-05-29' },
    { valueDate: '2024-11-30', exactly: '2026-02-28', dayMore: '2026-03-01' },
  ])('counts 15 calendar months from $valueDate', async ({ valueDate, exactly, dayMore }) => {
    await seedPensionAsset('Fund', [valueDate, 10_000_000]);

    expect(await oldValueItems(exactly)).toEqual([]);
    expect(await oldValueItems(dayMore)).toHaveLength(1);
  });

  it('lists nothing when the last value is zero', async () => {
    await seedPensionAsset('Fund', ['2023-12-31', 10_000_000], [A_DAY_OLDER, 0]);
    await seedLifePolicy('Policy', ['2023-12-31', 2_000_000], [A_DAY_OLDER, 0]);

    expect(await oldValueItems()).toEqual([]);
  });

  it('lists nothing for an asset with no value yet', async () => {
    await seedPensionAsset('Fund');
    await seedLifePolicy('Policy');

    expect(await oldValueItems()).toEqual([]);
  });

  it('goes away once a newer value is entered, even at the same amount', async () => {
    const assetId = await seedPensionAsset('Fund', [A_DAY_OLDER, 10_000_000]);
    const policyId = await seedLifePolicy('Policy', [A_DAY_OLDER, 2_000_000]);
    expect((await oldValueItems()).map((item) => item.subject)).toEqual([assetId, policyId]);

    await recordPensionAssetValue(t.ctx, assetId, { date: TODAY, amountMinor: 10_000_000 });
    expect((await oldValueItems()).map((item) => item.subject)).toEqual([policyId]);

    await recordLifePolicyValue(t.ctx, policyId, { date: TODAY, amountMinor: 2_000_000 });
    expect(await oldValueItems()).toEqual([]);
  });

  it('is read once the bell is opened, and unread again when its last value is older', async () => {
    const id = await seedPensionAsset('Fund', ['2024-12-31', 9_000_000]);
    const newer = await recordPensionAssetValue(t.ctx, id, {
      date: A_DAY_OLDER,
      amountMinor: 10_000_000,
    });
    await markAttentionSeen(t.ctx, { today: TODAY });
    expect((await oldValueItems()).map((item) => item.unread)).toEqual([false]);

    await deletePensionAssetValue(t.ctx, newer.id);

    expect((await oldValueItems()).map((item) => item.unread)).toEqual([true]);
  });
});
