import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { listHistory } from '../history';
import {
  createHolder,
  createLifePolicy,
  deleteHolder,
  deleteLifePolicy,
  deleteLifePolicyValue,
  getLifePolicy,
  listHolders,
  listLifePolicies,
  recordLifePolicyValue,
  updateLifePolicy,
  updateLifePolicyValue,
  type Holder,
  type LifePolicy,
} from '.';

const t = setupTestDatabase();
const TODAY = '2026-12-15';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const anna = (): Promise<Holder> => createHolder(t.ctx, { name: 'Anna' });

/** Anna's Life policy, tied to 3a. */
async function annasPolicy(): Promise<LifePolicy> {
  const holder = await anna();
  return createLifePolicy(t.ctx, { name: 'Policy', holderId: holder.id, isTiedTo3a: true });
}

describe('Life policies', () => {
  it('creates Life policies, listed by name with no value yet', async () => {
    const holder = await anna();
    const tied = await createLifePolicy(t.ctx, {
      name: ' Pillar policy ',
      holderId: holder.id,
      isTiedTo3a: true,
    });
    const free = await createLifePolicy(t.ctx, {
      name: 'free policy',
      holderId: holder.id,
      isTiedTo3a: false,
    });

    expect(tied).toEqual({
      id: expect.any(String),
      name: 'Pillar policy',
      holderId: holder.id,
      isTiedTo3a: true,
    });
    const unvalued = { holderName: 'Anna', valueMinor: 0, valueDate: null, isClosed: false };
    expect(await listLifePolicies(t.ctx, { date: TODAY })).toEqual([
      { ...free, ...unvalued },
      { ...tied, ...unvalued },
    ]);
  });

  it('requires a name, a Holder that exists and whether it is tied to 3a', async () => {
    const holder = await anna();
    const valid = { name: 'Policy', holderId: holder.id, isTiedTo3a: true };
    const refused = (
      input: { name?: string; holderId?: string; isTiedTo3a?: null },
      code: string,
      message: string,
    ) =>
      expect(createLifePolicy(t.ctx, { ...valid, ...input })).rejects.toMatchObject({
        code,
        message,
      });

    await refused({ name: ' ' }, 'validation', 'Life policy name is required');
    await refused({ holderId: '' }, 'validation', 'Holder is required');
    await refused({ holderId: UNKNOWN_ID }, 'not_found', 'Holder not found');
    await refused({ isTiedTo3a: null }, 'validation', 'Choose whether it is tied to 3a');
    expect(await listLifePolicies(t.ctx, { date: TODAY })).toEqual([]);
  });

  it('changes its name, Holder and whether it is tied to 3a', async () => {
    const policy = await annasPolicy();
    const paul = await createHolder(t.ctx, { name: 'Paul' });
    const changed = { name: 'Savings policy', holderId: paul.id, isTiedTo3a: false };

    expect(await updateLifePolicy(t.ctx, policy.id, changed)).toEqual({
      id: policy.id,
      ...changed,
    });

    expect(await listLifePolicies(t.ctx, { date: TODAY })).toMatchObject([
      { ...changed, holderName: 'Paul' },
    ]);
    await expect(
      updateLifePolicy(t.ctx, policy.id, { ...changed, isTiedTo3a: null }),
    ).rejects.toMatchObject({ code: 'validation' });
    await expect(updateLifePolicy(t.ctx, UNKNOWN_ID, changed)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Life policy not found',
    });
  });

  it('is deleted with its values, leaving the others', async () => {
    const policy = await annasPolicy();
    const other = await createLifePolicy(t.ctx, { ...policy, name: 'Other' });
    await recordLifePolicyValue(t.ctx, policy.id, { date: '2024-12-31', amountMinor: 500 });
    await recordLifePolicyValue(t.ctx, other.id, { date: '2024-12-31', amountMinor: 700 });

    await deleteLifePolicy(t.ctx, policy.id);

    expect(await listLifePolicies(t.ctx, { date: TODAY })).toMatchObject([
      { id: other.id, valueMinor: 700 },
    ]);
    await expect(deleteLifePolicy(t.ctx, policy.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('keeps its Holder from being deleted, even once closed', async () => {
    const policy = await annasPolicy();
    await recordLifePolicyValue(t.ctx, policy.id, { date: '2024-12-31', amountMinor: 0 });

    await expect(deleteHolder(t.ctx, policy.holderId)).rejects.toMatchObject({
      code: 'conflict',
      message: `"Anna" can't be deleted while a Life policy names this Holder: "Policy". Change the Holder there first.`,
    });

    await deleteLifePolicy(t.ctx, policy.id);
    await deleteHolder(t.ctx, policy.holderId);
    expect(await listHolders(t.ctx)).toEqual([]);
  });

  it('records every change in the History', async () => {
    const policy = await annasPolicy();
    await updateLifePolicy(t.ctx, policy.id, { ...policy, isTiedTo3a: false });
    const value = await recordLifePolicyValue(t.ctx, policy.id, {
      date: '2024-12-31',
      amountMinor: 500,
    });
    await updateLifePolicyValue(t.ctx, value.id, { date: '2024-12-31', amountMinor: 600 });
    await deleteLifePolicy(t.ctx, policy.id);

    const changes = async (entityType: 'life_policy' | 'life_policy_value') =>
      (await listHistory(t.ctx, { entityType }))
        .map(({ entityId, field, before, after }) => [entityId, field, before, after])
        .reverse();
    expect(await changes('life_policy')).toEqual([
      [policy.id, 'name', null, 'Policy'],
      [policy.id, 'holderId', null, policy.holderId],
      [policy.id, 'isTiedTo3a', null, true],
      [policy.id, 'isTiedTo3a', true, false],
      [policy.id, 'name', 'Policy', null],
      [policy.id, 'holderId', policy.holderId, null],
      [policy.id, 'isTiedTo3a', false, null],
    ]);
    expect(await changes('life_policy_value')).toEqual([
      [value.id, 'lifePolicyId', null, policy.id],
      [value.id, 'date', null, '2024-12-31'],
      [value.id, 'amountMinor', null, 500],
      [value.id, 'amountMinor', 500, 600],
      [value.id, 'lifePolicyId', policy.id, null],
      [value.id, 'date', '2024-12-31', null],
      [value.id, 'amountMinor', 600, null],
    ]);
  });
});

describe('the surrender values of a Life policy', () => {
  it('hold from their date until the next, listed newest first with their change', async () => {
    const policy = await annasPolicy();
    const later = await recordLifePolicyValue(t.ctx, policy.id, {
      date: '2025-12-31',
      amountMinor: 450,
    });
    const first = await recordLifePolicyValue(t.ctx, policy.id, {
      date: '2024-12-31',
      amountMinor: 500,
    });

    const on = (date: string) => getLifePolicy(t.ctx, policy.id, { date });
    expect(await on('2024-12-30')).toMatchObject({ valueMinor: 0, valueDate: null });
    expect(await on('2025-12-30')).toEqual({
      ...policy,
      holderName: 'Anna',
      valueMinor: 500,
      valueDate: '2024-12-31',
      isClosed: false,
      values: [
        { ...later, changeMinor: -50 },
        { ...first, changeMinor: null },
      ],
    });
    expect(await on(TODAY)).toMatchObject({ valueMinor: 450, valueDate: '2025-12-31' });
    for (const id of [UNKNOWN_ID, 'nope']) {
      await expect(getLifePolicy(t.ctx, id, { date: TODAY })).rejects.toMatchObject({
        code: 'not_found',
        message: 'Life policy not found',
      });
    }
  });

  it('close it at zero, keeping its history', async () => {
    const policy = await annasPolicy();
    await recordLifePolicyValue(t.ctx, policy.id, { date: '2024-12-31', amountMinor: 500 });
    await recordLifePolicyValue(t.ctx, policy.id, { date: '2026-06-30', amountMinor: 0 });

    expect(await listLifePolicies(t.ctx, { date: '2026-06-29' })).toMatchObject([
      { valueMinor: 500, isClosed: false },
    ]);
    expect(await listLifePolicies(t.ctx, { date: TODAY })).toMatchObject([
      { valueMinor: 0, valueDate: '2026-06-30', isClosed: true },
    ]);
  });

  it('refuse a negative one, a second on a date and an unknown Life policy', async () => {
    const policy = await annasPolicy();
    const value = { date: '2025-12-31', amountMinor: 500 };
    await recordLifePolicyValue(t.ctx, policy.id, value);

    await expect(
      recordLifePolicyValue(t.ctx, policy.id, { date: '2025-01-01', amountMinor: -1 }),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'A surrender value cannot be negative',
    });
    await expect(recordLifePolicyValue(t.ctx, policy.id, value)).rejects.toMatchObject({
      code: 'conflict',
      message: 'This Life policy already has a surrender value on 2025-12-31',
    });
    await expect(recordLifePolicyValue(t.ctx, UNKNOWN_ID, value)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Life policy not found',
    });
  });

  it('can be edited and deleted', async () => {
    const policy = await annasPolicy();
    const early = await recordLifePolicyValue(t.ctx, policy.id, {
      date: '2024-12-31',
      amountMinor: 500,
    });
    const late = await recordLifePolicyValue(t.ctx, policy.id, {
      date: '2025-12-31',
      amountMinor: 700,
    });

    await updateLifePolicyValue(t.ctx, early.id, { date: '2025-01-31', amountMinor: 550 });
    await deleteLifePolicyValue(t.ctx, late.id);

    expect(await listLifePolicies(t.ctx, { date: TODAY })).toMatchObject([
      { valueMinor: 550, valueDate: '2025-01-31' },
    ]);
  });
});
