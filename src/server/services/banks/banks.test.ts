import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { listHistory } from '../history';
import { createBank, listBanks, updateBank } from '.';

const t = setupTestDatabase();

describe('Banks', () => {
  it('creates a Bank that is then listed', async () => {
    const created = await createBank(t.ctx, { name: 'BCGE' });

    expect(created).toEqual({ id: expect.any(String), name: 'BCGE', website: null });
    expect(await listBanks(t.ctx)).toEqual([created]);
  });

  it('trims the name and rejects a blank one', async () => {
    expect(await createBank(t.ctx, { name: '  UBS ' })).toMatchObject({ name: 'UBS' });

    await expect(createBank(t.ctx, { name: '   ' })).rejects.toMatchObject({
      code: 'validation',
      message: 'Bank name is required',
    });
    expect(await listBanks(t.ctx)).toHaveLength(1);
  });

  it('rejects a second Bank with the same name, ignoring case', async () => {
    await createBank(t.ctx, { name: 'Crédit Agricole' });

    await expect(createBank(t.ctx, { name: 'crédit agricole' })).rejects.toMatchObject({
      code: 'conflict',
      message: 'A Bank named "crédit agricole" already exists',
    });
    expect(await listBanks(t.ctx)).toHaveLength(1);
  });

  it('lists Banks alphabetically', async () => {
    for (const name of ['UBS', 'Cler', 'Crédit Agricole', 'BCGE']) {
      await createBank(t.ctx, { name });
    }

    const names = (await listBanks(t.ctx)).map((bank) => bank.name);

    expect(names).toEqual(['BCGE', 'Cler', 'Crédit Agricole', 'UBS']);
  });
});

describe("A Bank's website", () => {
  it('is none by default', async () => {
    expect(await createBank(t.ctx, { name: 'BCGE' })).toMatchObject({ website: null });
  });

  it('is kept as its bare host name', async () => {
    const bank = await createBank(t.ctx, { name: 'UBS', website: ' https://www.UBS.com/ch/en ' });

    expect(bank.website).toBe('ubs.com');
    expect(await listBanks(t.ctx)).toEqual([bank]);
  });

  it('rejects what is not a web address, creating nothing', async () => {
    await expect(createBank(t.ctx, { name: 'UBS', website: 'not a site' })).rejects.toMatchObject({
      code: 'validation',
      message: 'Website must be a web address, like ubs.com',
    });
    expect(await listBanks(t.ctx)).toEqual([]);
  });

  it('can be set, changed and cleared, each change in History', async () => {
    const bank = await createBank(t.ctx, { name: 'Cler' });
    const before = await listHistory(t.ctx);

    expect(await updateBank(t.ctx, bank.id, { website: 'cler.ch' })).toEqual({
      ...bank,
      website: 'cler.ch',
    });
    await updateBank(t.ctx, bank.id, { website: '' });

    expect((await listBanks(t.ctx))[0]!.website).toBeNull();
    const entries = (await listHistory(t.ctx)).slice(0, -before.length);
    expect(entries.map((entry) => [entry.field, entry.before, entry.after])).toEqual([
      ['website', 'cler.ch', null],
      ['website', null, 'cler.ch'],
    ]);
  });

  it('is kept by a rename, which is refused for a name another Bank has', async () => {
    const bank = await createBank(t.ctx, { name: 'Cler', website: 'cler.ch' });
    await createBank(t.ctx, { name: 'UBS' });

    const renamed = await updateBank(t.ctx, bank.id, { name: ' Bank Cler ' });

    expect(renamed).toEqual({ ...bank, name: 'Bank Cler' });
    expect((await listHistory(t.ctx))[0]).toMatchObject({
      field: 'name',
      before: 'Cler',
      after: 'Bank Cler',
    });
    await expect(updateBank(t.ctx, bank.id, { name: 'UBS' })).rejects.toMatchObject({
      code: 'conflict',
      message: 'A Bank named "UBS" already exists',
    });
    await expect(updateBank(t.ctx, bank.id, { name: ' ' })).rejects.toMatchObject({
      code: 'validation',
    });
  });

  it('cannot be set on a Bank that does not exist', async () => {
    await expect(updateBank(t.ctx, 'nope', { website: 'ubs.com' })).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(
      updateBank(t.ctx, '00000000-0000-4000-8000-000000000000', { website: 'ubs.com' }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});
