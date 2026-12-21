import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { listHistory } from '../history';
import { createHolder, deleteHolder, listHolders, renameHolder } from '.';

const t = setupTestDatabase();
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describe('Holders', () => {
  it('creates Holders, listed by name', async () => {
    const paul = await createHolder(t.ctx, { name: ' Paul ' });
    const anna = await createHolder(t.ctx, { name: 'anna' });

    expect(paul).toEqual({ id: expect.any(String), name: 'Paul' });
    expect(await listHolders(t.ctx)).toEqual([anna, paul]);
  });

  it('refuses a blank name and a name already used, ignoring case', async () => {
    await createHolder(t.ctx, { name: 'Anna' });
    const paul = await createHolder(t.ctx, { name: 'Paul' });

    await expect(createHolder(t.ctx, { name: '  ' })).rejects.toMatchObject({
      code: 'validation',
      message: 'Holder name is required',
    });
    await expect(createHolder(t.ctx, { name: 'ANNA' })).rejects.toMatchObject({
      code: 'conflict',
      message: 'A Holder named "ANNA" already exists',
    });
    await expect(renameHolder(t.ctx, paul.id, { name: 'anna' })).rejects.toMatchObject({
      code: 'conflict',
    });
    expect((await listHolders(t.ctx)).map(({ name }) => name)).toEqual(['Anna', 'Paul']);
  });

  it('renames a Holder, also to its own name in another case', async () => {
    const anna = await createHolder(t.ctx, { name: 'Ana' });

    expect(await renameHolder(t.ctx, anna.id, { name: 'ANA' })).toEqual({
      id: anna.id,
      name: 'ANA',
    });
    await renameHolder(t.ctx, anna.id, { name: 'Anna' });
    expect(await listHolders(t.ctx)).toEqual([{ id: anna.id, name: 'Anna' }]);
  });

  it('deletes a Holder nothing names', async () => {
    const anna = await createHolder(t.ctx, { name: 'Anna' });

    await deleteHolder(t.ctx, anna.id);

    expect(await listHolders(t.ctx)).toEqual([]);
  });

  it('refuses to rename or delete an unknown Holder', async () => {
    const notFound = { code: 'not_found', message: 'Holder not found' };
    await expect(renameHolder(t.ctx, UNKNOWN_ID, { name: 'Anna' })).rejects.toMatchObject(notFound);
    await expect(deleteHolder(t.ctx, UNKNOWN_ID)).rejects.toMatchObject(notFound);
    await expect(deleteHolder(t.ctx, 'nope')).rejects.toMatchObject(notFound);
  });

  it('records every change in the History', async () => {
    const anna = await createHolder(t.ctx, { name: 'Ana' });
    await renameHolder(t.ctx, anna.id, { name: 'Anna' });
    await deleteHolder(t.ctx, anna.id);

    expect(await listHistory(t.ctx, { entityType: 'holder', entityId: anna.id })).toMatchObject([
      { field: 'name', before: 'Anna', after: null },
      { field: 'name', before: 'Ana', after: 'Anna' },
      { field: 'name', before: null, after: 'Ana' },
    ]);
  });
});
