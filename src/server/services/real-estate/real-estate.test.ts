import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { listHistory } from '../history';
import {
  createRealEstate,
  deleteRealEstate,
  deleteValuation,
  getRealEstate,
  listRealEstate,
  recordValuation,
  renameRealEstate,
  updateValuation,
} from '.';

const t = setupTestDatabase();
const TODAY = '2026-12-15';

describe('Real Estate', () => {
  it('creates named Real Estate, listed by name with no value yet', async () => {
    const lake = await createRealEstate(t.ctx, { name: ' Lake house ' });
    const flat = await createRealEstate(t.ctx, { name: 'City flat' });

    expect(lake).toEqual({ id: expect.any(String), name: 'Lake house' });
    expect(await listRealEstate(t.ctx, { date: '2026-01-01' })).toEqual([
      { id: flat.id, name: 'City flat', valueMinor: 0, isSold: false },
      { id: lake.id, name: 'Lake house', valueMinor: 0, isSold: false },
    ]);
  });

  it('renames a Real Estate', async () => {
    const home = await createRealEstate(t.ctx, { name: 'Home' });

    const renamed = await renameRealEstate(t.ctx, home.id, { name: 'Chalet' });

    expect(renamed).toEqual({ id: home.id, name: 'Chalet' });
    expect(await listRealEstate(t.ctx, { date: TODAY })).toMatchObject([{ name: 'Chalet' }]);
  });

  it('refuses a blank name and a name already used, ignoring case', async () => {
    await createRealEstate(t.ctx, { name: 'Home' });
    const other = await createRealEstate(t.ctx, { name: 'Chalet' });

    await expect(createRealEstate(t.ctx, { name: '  ' })).rejects.toMatchObject({
      code: 'validation',
      message: 'Real Estate name is required',
    });
    await expect(createRealEstate(t.ctx, { name: 'home' })).rejects.toMatchObject({
      code: 'conflict',
      message: 'A Real Estate named "home" already exists',
    });
    await expect(renameRealEstate(t.ctx, other.id, { name: 'HOME' })).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('is worth its latest Valuation on or before a date, and nothing before the first', async () => {
    const home = await createRealEstate(t.ctx, { name: 'Home' });
    const first = await recordValuation(t.ctx, home.id, {
      date: '2024-03-01',
      amountMinor: 40_000_000,
    });
    await recordValuation(t.ctx, home.id, { date: '2025-06-30', amountMinor: 210_000_000 });

    expect(first).toEqual({
      id: expect.any(String),
      realEstateId: home.id,
      date: '2024-03-01',
      amountMinor: 40_000_000,
    });
    const valueOn = async (date: string) => (await listRealEstate(t.ctx, { date }))[0]!.valueMinor;
    expect(await valueOn('2024-02-29')).toBe(0);
    expect(await valueOn('2024-03-01')).toBe(40_000_000);
    expect(await valueOn('2025-01-15')).toBe(40_000_000);
    expect(await valueOn('2025-06-30')).toBe(210_000_000);
    expect(await valueOn(TODAY)).toBe(210_000_000);
  });

  it('shows as sold from a last Valuation of zero', async () => {
    const flat = await createRealEstate(t.ctx, { name: 'Flat' });
    await recordValuation(t.ctx, flat.id, { date: '2020-01-01', amountMinor: 90_000_000 });
    await recordValuation(t.ctx, flat.id, { date: '2026-05-31', amountMinor: 0 });

    expect(await listRealEstate(t.ctx, { date: '2026-05-30' })).toMatchObject([
      { valueMinor: 90_000_000, isSold: false },
    ]);
    expect(await listRealEstate(t.ctx, { date: TODAY })).toMatchObject([
      { valueMinor: 0, isSold: true },
    ]);
  });

  it('refuses a second Valuation on a date and a negative one', async () => {
    const home = await createRealEstate(t.ctx, { name: 'Home' });
    await recordValuation(t.ctx, home.id, { date: '2025-01-01', amountMinor: 100 });

    await expect(
      recordValuation(t.ctx, home.id, { date: '2025-01-01', amountMinor: 200 }),
    ).rejects.toMatchObject({
      code: 'conflict',
      message: 'This Real Estate already has a Valuation on 2025-01-01',
    });
    await expect(
      recordValuation(t.ctx, home.id, { date: '2025-02-01', amountMinor: -1 }),
    ).rejects.toMatchObject({ code: 'validation', message: 'A Valuation cannot be negative' });
    await expect(
      recordValuation(t.ctx, home.id, { date: '2025-02-01', amountMinor: 0 }),
    ).resolves.toMatchObject({ amountMinor: 0 });
  });

  it('edits and deletes a Valuation', async () => {
    const home = await createRealEstate(t.ctx, { name: 'Home' });
    const early = await recordValuation(t.ctx, home.id, { date: '2025-01-01', amountMinor: 100 });
    const late = await recordValuation(t.ctx, home.id, { date: '2025-06-01', amountMinor: 300 });

    const edited = await updateValuation(t.ctx, early.id, { date: '2025-02-01', amountMinor: 150 });
    expect(edited).toEqual({ ...early, date: '2025-02-01', amountMinor: 150 });
    expect(await listRealEstate(t.ctx, { date: '2025-01-15' })).toMatchObject([{ valueMinor: 0 }]);
    expect(await listRealEstate(t.ctx, { date: '2025-03-01' })).toMatchObject([
      { valueMinor: 150 },
    ]);
    await expect(
      updateValuation(t.ctx, early.id, { date: '2025-06-01', amountMinor: 150 }),
    ).rejects.toMatchObject({ code: 'conflict' });

    await deleteValuation(t.ctx, late.id);
    expect(await listRealEstate(t.ctx, { date: TODAY })).toMatchObject([{ valueMinor: 150 }]);
    await expect(deleteValuation(t.ctx, late.id)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Valuation not found',
    });
  });

  it('reads a Real Estate on a date with its Valuations, newest first, each with its change', async () => {
    const home = await createRealEstate(t.ctx, { name: 'Home' });
    const built = await recordValuation(t.ctx, home.id, { date: '2024-03-01', amountMinor: 400 });
    const done = await recordValuation(t.ctx, home.id, { date: '2025-06-30', amountMinor: 2_100 });
    const later = await recordValuation(t.ctx, home.id, { date: '2026-06-30', amountMinor: 2_000 });

    expect(await getRealEstate(t.ctx, home.id, { date: '2026-01-01' })).toEqual({
      id: home.id,
      name: 'Home',
      date: '2026-01-01',
      valueMinor: 2_100,
      isSold: false,
      valuations: [
        { ...later, changeMinor: -100 },
        { ...done, changeMinor: 1_700 },
        { ...built, changeMinor: null },
      ],
    });
    await expect(getRealEstate(t.ctx, 'nope', { date: TODAY })).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('deletes a Real Estate with its Valuations', async () => {
    const home = await createRealEstate(t.ctx, { name: 'Home' });
    const keep = await createRealEstate(t.ctx, { name: 'Chalet' });
    await recordValuation(t.ctx, home.id, { date: '2025-01-01', amountMinor: 100 });

    await deleteRealEstate(t.ctx, home.id);

    expect(await listRealEstate(t.ctx, { date: TODAY })).toMatchObject([{ id: keep.id }]);
    await expect(getRealEstate(t.ctx, home.id, { date: TODAY })).rejects.toMatchObject({
      code: 'not_found',
      message: 'Real Estate not found',
    });
    const deleted = await listHistory(t.ctx, { entityType: 'valuation' });
    expect(deleted[0]).toMatchObject({ field: expect.any(String), after: null });
    await expect(deleteRealEstate(t.ctx, home.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('records every change in History', async () => {
    const home = await createRealEstate(t.ctx, { name: 'Home' });
    await renameRealEstate(t.ctx, home.id, { name: 'Chalet' });
    const valuation = await recordValuation(t.ctx, home.id, {
      date: '2025-01-01',
      amountMinor: 100,
    });
    await updateValuation(t.ctx, valuation.id, { date: '2025-01-01', amountMinor: 120 });
    await deleteValuation(t.ctx, valuation.id);
    await deleteRealEstate(t.ctx, home.id);

    const entries = await listHistory(t.ctx);
    const changes = entries
      .map(({ entityType, entityId, field, before, after }) => ({
        entityType,
        entityId,
        field,
        before,
        after,
      }))
      .reverse();
    expect(changes).toEqual([
      { entityType: 'real_estate', entityId: home.id, field: 'name', before: null, after: 'Home' },
      {
        entityType: 'real_estate',
        entityId: home.id,
        field: 'name',
        before: 'Home',
        after: 'Chalet',
      },
      ...['realEstateId', 'date', 'amountMinor'].map((field) => ({
        entityType: 'valuation',
        entityId: valuation.id,
        field,
        before: null,
        after: { realEstateId: home.id, date: '2025-01-01', amountMinor: 100 }[field],
      })),
      {
        entityType: 'valuation',
        entityId: valuation.id,
        field: 'amountMinor',
        before: 100,
        after: 120,
      },
      ...['realEstateId', 'date', 'amountMinor'].map((field) => ({
        entityType: 'valuation',
        entityId: valuation.id,
        field,
        before: { realEstateId: home.id, date: '2025-01-01', amountMinor: 120 }[field],
        after: null,
      })),
      {
        entityType: 'real_estate',
        entityId: home.id,
        field: 'name',
        before: 'Chalet',
        after: null,
      },
    ]);
  });

  it('refuses to rename a Real Estate that does not exist', async () => {
    await expect(renameRealEstate(t.ctx, 'nope', { name: 'X' })).rejects.toMatchObject({
      code: 'not_found',
      message: 'Real Estate not found',
    });
  });
});
