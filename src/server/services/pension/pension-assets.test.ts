import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { fixToday, loadSection, seedAccount } from '@test/support/analytics';
import { seedTransactions } from '@test/support/transactions';
import { presetPeriod } from '@/lib/analytics/period';
import { listHistory } from '../history';
import {
  createHolder,
  createPensionAsset,
  deleteHolder,
  deletePensionAsset,
  deletePensionAssetValue,
  getPensionAsset,
  listHolders,
  listPensionAssets,
  recordPensionAssetValue,
  updatePensionAsset,
  updatePensionAssetValue,
  type Holder,
  type PensionAsset,
  type ValuedPensionAsset,
} from '.';

const t = setupTestDatabase();
const TODAY = '2026-12-15';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const anna = (): Promise<Holder> => createHolder(t.ctx, { name: 'Anna' });

afterEach(() => {
  vi.useRealTimers();
});

/** Anna's pension fund. */
async function annasFund(): Promise<PensionAsset> {
  const holder = await anna();
  return createPensionAsset(t.ctx, { name: 'Fund', holderId: holder.id, type: 'pension_fund' });
}

describe('Pension assets', () => {
  it('creates Pension assets, listed by name with no value yet', async () => {
    const holder = await anna();
    const vested = await createPensionAsset(t.ctx, {
      name: ' Vested ',
      holderId: holder.id,
      type: 'vested_benefits',
    });
    const fund = await createPensionAsset(t.ctx, {
      name: 'fund',
      holderId: holder.id,
      type: 'pension_fund',
    });

    expect(vested).toEqual({
      id: expect.any(String),
      name: 'Vested',
      holderId: holder.id,
      type: 'vested_benefits',
    });
    const unvalued = { holderName: 'Anna', valueMinor: 0, valueDate: null, isClosed: false };
    expect(await listPensionAssets(t.ctx, { date: TODAY })).toEqual([
      { ...fund, ...unvalued },
      { ...vested, ...unvalued },
    ]);
  });

  it('requires a name, a Holder that exists and a type', async () => {
    const holder = await anna();
    const valid = { name: 'Fund', holderId: holder.id, type: 'pension_fund' };
    const refused = (input: Partial<typeof valid>, code: string, message: string) =>
      expect(createPensionAsset(t.ctx, { ...valid, ...input })).rejects.toMatchObject({
        code,
        message,
      });

    await refused({ name: ' ' }, 'validation', 'Pension asset name is required');
    await refused({ holderId: '' }, 'validation', 'Holder is required');
    await refused({ holderId: UNKNOWN_ID }, 'not_found', 'Holder not found');
    await refused(
      { type: 'savings' },
      'validation',
      'Type must be pension fund or vested benefits',
    );
    expect(await listPensionAssets(t.ctx, { date: TODAY })).toEqual([]);
  });

  it('changes its name, Holder and type', async () => {
    const fund = await annasFund();
    const paul = await createHolder(t.ctx, { name: 'Paul' });
    const changed = { name: 'Freedom', holderId: paul.id, type: 'vested_benefits' };

    expect(await updatePensionAsset(t.ctx, fund.id, changed)).toEqual({ id: fund.id, ...changed });

    expect(await listPensionAssets(t.ctx, { date: TODAY })).toMatchObject([
      { ...changed, holderName: 'Paul' },
    ]);
    await expect(
      updatePensionAsset(t.ctx, fund.id, { ...changed, holderId: '' }),
    ).rejects.toMatchObject({ code: 'validation', message: 'Holder is required' });
    await expect(updatePensionAsset(t.ctx, UNKNOWN_ID, changed)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Pension asset not found',
    });
  });

  it('reads one on a date with its values, newest first, each with its change', async () => {
    const fund = await annasFund();
    const first = await recordPensionAssetValue(t.ctx, fund.id, {
      date: '2024-12-31',
      amountMinor: 500,
    });
    const second = await recordPensionAssetValue(t.ctx, fund.id, {
      date: '2025-12-31',
      amountMinor: 450,
    });

    expect(await getPensionAsset(t.ctx, fund.id, { date: '2025-06-30' })).toEqual({
      ...fund,
      holderName: 'Anna',
      valueMinor: 500,
      valueDate: '2024-12-31',
      isClosed: false,
      values: [
        { ...second, changeMinor: -50 },
        { ...first, changeMinor: null },
      ],
    });
    for (const id of [UNKNOWN_ID, 'nope']) {
      await expect(getPensionAsset(t.ctx, id, { date: TODAY })).rejects.toMatchObject({
        code: 'not_found',
        message: 'Pension asset not found',
      });
    }
  });

  it('is deleted with its values, leaving the others', async () => {
    const fund = await annasFund();
    const other = await createPensionAsset(t.ctx, { ...fund, name: 'Other' });
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2024-12-31', amountMinor: 500 });
    await recordPensionAssetValue(t.ctx, other.id, { date: '2024-12-31', amountMinor: 700 });

    await deletePensionAsset(t.ctx, fund.id);

    expect(await listPensionAssets(t.ctx, { date: TODAY })).toMatchObject([
      { id: other.id, valueMinor: 700 },
    ]);
    await expect(deletePensionAsset(t.ctx, fund.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('keeps its Holder from being deleted, even once closed', async () => {
    const fund = await annasFund();
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2024-12-31', amountMinor: 0 });

    await expect(deleteHolder(t.ctx, fund.holderId)).rejects.toMatchObject({
      code: 'conflict',
      message: `"Anna" can't be deleted while a Pension asset names this Holder: "Fund". Change the Holder there first.`,
    });
    expect(await listHolders(t.ctx)).toHaveLength(1);

    await deletePensionAsset(t.ctx, fund.id);
    await deleteHolder(t.ctx, fund.holderId);
    expect(await listHolders(t.ctx)).toEqual([]);
  });

  it('records every change in the History', async () => {
    const fund = await annasFund();
    await updatePensionAsset(t.ctx, fund.id, { ...fund, name: 'Plan' });
    const value = await recordPensionAssetValue(t.ctx, fund.id, {
      date: '2024-12-31',
      amountMinor: 500,
    });
    await updatePensionAssetValue(t.ctx, value.id, { date: '2024-12-31', amountMinor: 600 });
    await deletePensionAsset(t.ctx, fund.id);

    const changes = async (entityType: 'pension_asset' | 'pension_asset_value') =>
      (await listHistory(t.ctx, { entityType }))
        .map(({ entityId, field, before, after }) => [entityId, field, before, after])
        .reverse();
    expect(await changes('pension_asset')).toEqual([
      [fund.id, 'name', null, 'Fund'],
      [fund.id, 'holderId', null, fund.holderId],
      [fund.id, 'type', null, 'pension_fund'],
      [fund.id, 'name', 'Fund', 'Plan'],
      [fund.id, 'name', 'Plan', null],
      [fund.id, 'holderId', fund.holderId, null],
      [fund.id, 'type', 'pension_fund', null],
    ]);
    expect(await changes('pension_asset_value')).toEqual([
      [value.id, 'pensionAssetId', null, fund.id],
      [value.id, 'date', null, '2024-12-31'],
      [value.id, 'amountMinor', null, 500],
      [value.id, 'amountMinor', 500, 600],
      [value.id, 'pensionAssetId', fund.id, null],
      [value.id, 'date', '2024-12-31', null],
      [value.id, 'amountMinor', 600, null],
    ]);
  });

  it('changes neither Net worth nor the Profit and loss', async () => {
    fixToday('2025-05-20');
    const current = await seedAccount(t.ctx, 'Current');
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-11-30', amountMinor: 1_000_00 },
      { bookingDate: '2025-05-02', amountMinor: 200_00 },
    ]);
    const period = presetPeriod('quarter-to-date');
    const figures = async () => [
      await loadSection(t.ctx, period, 'keyFigures'),
      await loadSection(t.ctx, period, 'profitAndLoss'),
    ];
    const before = await figures();

    const fund = await annasFund();
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2024-12-31', amountMinor: 500_00 });
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2025-04-30', amountMinor: 900_00 });

    expect(await figures()).toEqual(before);
  });
});

describe('the values of a Pension asset', () => {
  it('hold from their date until the next, with nothing before the first', async () => {
    const fund = await annasFund();
    // Entered newest first: an older certificate can be recorded later.
    const later = await recordPensionAssetValue(t.ctx, fund.id, {
      date: '2025-12-31',
      amountMinor: 120_000_00,
    });
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2024-12-31', amountMinor: 100_000_00 });

    expect(later).toEqual({
      id: expect.any(String),
      pensionAssetId: fund.id,
      date: '2025-12-31',
      amountMinor: 120_000_00,
    });
    const on = async (date: string) => {
      const [{ valueMinor, valueDate }] = (await listPensionAssets(t.ctx, { date })) as [
        ValuedPensionAsset,
      ];
      return [valueMinor, valueDate];
    };
    expect(await on('2024-12-30')).toEqual([0, null]);
    expect(await on('2024-12-31')).toEqual([100_000_00, '2024-12-31']);
    expect(await on('2025-12-30')).toEqual([100_000_00, '2024-12-31']);
    expect(await on(TODAY)).toEqual([120_000_00, '2025-12-31']);
  });

  it('close it at zero, keeping its history', async () => {
    const fund = await annasFund();
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2024-12-31', amountMinor: 500 });
    await recordPensionAssetValue(t.ctx, fund.id, { date: '2026-06-30', amountMinor: 0 });

    expect(await listPensionAssets(t.ctx, { date: '2026-06-29' })).toMatchObject([
      { valueMinor: 500, isClosed: false },
    ]);
    expect(await listPensionAssets(t.ctx, { date: TODAY })).toMatchObject([
      { valueMinor: 0, valueDate: '2026-06-30', isClosed: true },
    ]);
  });

  it('refuse a negative one, a second on a date and an unknown Pension asset', async () => {
    const fund = await annasFund();
    const value = { date: '2025-12-31', amountMinor: 500 };
    await recordPensionAssetValue(t.ctx, fund.id, value);

    await expect(
      recordPensionAssetValue(t.ctx, fund.id, { date: '2025-01-01', amountMinor: -1 }),
    ).rejects.toMatchObject({ code: 'validation', message: 'A value cannot be negative' });
    await expect(recordPensionAssetValue(t.ctx, fund.id, value)).rejects.toMatchObject({
      code: 'conflict',
      message: 'This Pension asset already has a value on 2025-12-31',
    });
    await expect(recordPensionAssetValue(t.ctx, UNKNOWN_ID, value)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Pension asset not found',
    });
  });

  it('can be edited and deleted', async () => {
    const fund = await annasFund();
    const early = await recordPensionAssetValue(t.ctx, fund.id, {
      date: '2024-12-31',
      amountMinor: 500,
    });
    const late = await recordPensionAssetValue(t.ctx, fund.id, {
      date: '2025-12-31',
      amountMinor: 700,
    });

    await expect(
      updatePensionAssetValue(t.ctx, early.id, { date: '2025-12-31', amountMinor: 1 }),
    ).rejects.toMatchObject({ code: 'conflict' });
    await updatePensionAssetValue(t.ctx, early.id, { date: '2025-01-31', amountMinor: 550 });
    await deletePensionAssetValue(t.ctx, late.id);

    expect(await listPensionAssets(t.ctx, { date: TODAY })).toMatchObject([
      { valueMinor: 550, valueDate: '2025-01-31' },
    ]);
    await expect(deletePensionAssetValue(t.ctx, late.id)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Value not found',
    });
  });
});
