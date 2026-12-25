import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createCategory, createCategoryGroup } from '../categories';
import { listHistory } from '../history';
import {
  createTaxGroup,
  deleteTaxGroup,
  listCategoryMarks,
  markCategory,
  readTaxFile,
  renameTaxGroup,
} from '.';

const t = setupTestDatabase();
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

async function taxGroupNames(): Promise<string[]> {
  const file = await readTaxFile(t.ctx, { year: 2025, today: '2026-03-20' });
  return file.taxGroups.map(({ name }) => name);
}

/** The Tax group each Category is marked with, by the Category's name. */
async function marks(): Promise<Record<string, string | null>> {
  const categories = await listCategoryMarks(t.ctx);
  return Object.fromEntries(categories.map(({ name, taxGroupId }) => [name, taxGroupId]));
}

async function healthCategory(name = 'Doctor') {
  const group = await createCategoryGroup(t.ctx, { name: `Health ${name}`, type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name });
}

describe('Tax groups', () => {
  it('starts with none, then lists those created by name', async () => {
    expect(await taxGroupNames()).toEqual([]);

    const health = await createTaxGroup(t.ctx, { name: ' Health ' });
    await createTaxGroup(t.ctx, { name: 'donations' });

    expect(health).toEqual({ id: expect.any(String), name: 'Health' });
    expect(await taxGroupNames()).toEqual(['donations', 'Health']);
  });

  it('refuses a blank name and a name already used, ignoring case', async () => {
    await createTaxGroup(t.ctx, { name: 'Health' });
    const donations = await createTaxGroup(t.ctx, { name: 'Donations' });

    await expect(createTaxGroup(t.ctx, { name: '  ' })).rejects.toMatchObject({
      code: 'validation',
      message: 'Tax group name is required',
    });
    await expect(createTaxGroup(t.ctx, { name: 'HEALTH' })).rejects.toMatchObject({
      code: 'conflict',
      message: 'A Tax group named "HEALTH" already exists',
    });
    await expect(renameTaxGroup(t.ctx, donations.id, { name: 'health' })).rejects.toMatchObject({
      code: 'conflict',
    });
    expect(await taxGroupNames()).toEqual(['Donations', 'Health']);
  });

  it('renames a Tax group, also to its own name in another case', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Helth' });

    await renameTaxGroup(t.ctx, health.id, { name: 'HELTH' });
    expect(await renameTaxGroup(t.ctx, health.id, { name: 'Health' })).toEqual({
      id: health.id,
      name: 'Health',
    });

    expect(await taxGroupNames()).toEqual(['Health']);
  });

  it('refuses to rename or delete an unknown Tax group', async () => {
    const notFound = { code: 'not_found', message: 'Tax group not found' };
    await expect(renameTaxGroup(t.ctx, UNKNOWN_ID, { name: 'Health' })).rejects.toMatchObject(
      notFound,
    );
    await expect(deleteTaxGroup(t.ctx, UNKNOWN_ID)).rejects.toMatchObject(notFound);
    await expect(deleteTaxGroup(t.ctx, 'nope')).rejects.toMatchObject(notFound);
  });
});

describe('Marking Categories', () => {
  it('gives a Category at most one Tax group, which can be changed and removed', async () => {
    const doctor = await healthCategory();
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const other = await createTaxGroup(t.ctx, { name: 'Other' });
    expect(await marks()).toEqual({ Doctor: null });

    await markCategory(t.ctx, doctor.id, { taxGroupId: health.id });
    expect(await marks()).toEqual({ Doctor: health.id });

    await markCategory(t.ctx, doctor.id, { taxGroupId: other.id });
    expect(await marks()).toEqual({ Doctor: other.id });

    await markCategory(t.ctx, doctor.id, { taxGroupId: null });
    expect(await marks()).toEqual({ Doctor: null });
  });

  it('refuses an unknown Category or Tax group', async () => {
    const doctor = await healthCategory();
    const health = await createTaxGroup(t.ctx, { name: 'Health' });

    await expect(markCategory(t.ctx, UNKNOWN_ID, { taxGroupId: health.id })).rejects.toMatchObject({
      code: 'not_found',
      message: 'Category not found',
    });
    await expect(markCategory(t.ctx, doctor.id, { taxGroupId: UNKNOWN_ID })).rejects.toMatchObject({
      code: 'not_found',
      message: 'Tax group not found',
    });
  });

  it('keeps the Categories of a deleted Tax group, without their mark', async () => {
    const doctor = await healthCategory();
    const gift = await healthCategory('Gift');
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const donations = await createTaxGroup(t.ctx, { name: 'Donations' });
    await markCategory(t.ctx, doctor.id, { taxGroupId: health.id });
    await markCategory(t.ctx, gift.id, { taxGroupId: donations.id });

    await deleteTaxGroup(t.ctx, health.id);

    expect(await taxGroupNames()).toEqual(['Donations']);
    expect(await marks()).toEqual({ Doctor: null, Gift: donations.id });
  });
});

describe('The History of Tax groups and marks', () => {
  it('records creating, renaming and deleting a Tax group', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Helth' });
    await renameTaxGroup(t.ctx, health.id, { name: 'Health' });
    await deleteTaxGroup(t.ctx, health.id);

    expect(
      await listHistory(t.ctx, { entityType: 'tax_group', entityId: health.id }),
    ).toMatchObject([
      { field: 'name', before: 'Health', after: null },
      { field: 'name', before: 'Helth', after: 'Health' },
      { field: 'name', before: null, after: 'Helth' },
    ]);
  });

  it('records each mark, and in one Batch those a deleted Tax group takes with it', async () => {
    const doctor = await healthCategory();
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    await markCategory(t.ctx, doctor.id, { taxGroupId: health.id });
    await deleteTaxGroup(t.ctx, health.id);

    const [cleared, marked] = await listHistory(t.ctx, {
      entityType: 'category',
      entityId: doctor.id,
    });
    const [deleted] = await listHistory(t.ctx, { entityType: 'tax_group', entityId: health.id });
    expect(marked).toMatchObject({ field: 'taxGroupId', before: null, after: health.id });
    expect(cleared).toMatchObject({ field: 'taxGroupId', before: health.id, after: null });
    expect(cleared?.batchId).toBe(deleted?.batchId);
  });
});
