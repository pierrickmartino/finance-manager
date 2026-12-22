import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createBank } from '../banks';
import { listHistory } from '../history';
import {
  commitImport,
  discardImport,
  getImportPreview,
  listImports,
  previewImport,
  undoImport,
  type Import,
  type ImportPreview,
} from '../imports';
import { createManualTransaction } from '../transactions/manual';
import { createAccount, getAccount, updateAccount, type Account, type AccountInput } from '.';

const t = setupTestDatabase();

const FIXTURES = path.join(import.meta.dirname, '../../../../test/fixtures/import');
const UBS_OCTOBER = 'ubs/ubs-chf-2025-10.csv';
const UBS_OVERLAP = 'ubs/ubs-chf-2025-10-16_2025-11-15-overlap.csv';

async function account(importFormat: AccountInput['importFormat']): Promise<Account> {
  const bank = await createBank(t.ctx, { name: 'UBS' });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name: 'UBS current',
    currency: 'CHF',
    iban: 'CH6900235235123456010',
    kind: 'current',
    importFormat,
    openingBalanceMinor: 0,
  });
}

/** Saves the Account's settings as they stand, with some of them changed. */
async function change(accountId: string, changes: Partial<AccountInput>): Promise<Account> {
  const { bankId, name, currency, iban, kind, importFormat, openingBalanceMinor, openingDate } =
    await getAccount(t.ctx, accountId);
  return updateAccount(t.ctx, accountId, {
    ...{ bankId, name, currency, iban, kind, importFormat, openingBalanceMinor, openingDate },
    ...changes,
  });
}

async function addManualTransaction(accountId: string): Promise<void> {
  await createManualTransaction(t.ctx, {
    accountId,
    bookingDate: '2025-10-03',
    amountMinor: -4200,
    description: 'Groceries',
  });
}

async function previewFixture(accountId: string, name: string): Promise<ImportPreview> {
  return previewImport(t.ctx, {
    accountId,
    fileName: path.basename(name),
    content: readFileSync(path.join(FIXTURES, name)),
  });
}

async function importFixture(accountId: string, name: string): Promise<Import> {
  const preview = await previewFixture(accountId, name);
  return commitImport(t.ctx, { previewId: preview.id });
}

describe("an Account's Import format", () => {
  it('can be given, changed and removed while the Account has only Manual transactions', async () => {
    const { id } = await account(null);
    await addManualTransaction(id);

    await expect(change(id, { importFormat: 'camt053' })).resolves.toMatchObject({
      importFormat: 'camt053',
    });
    await expect(change(id, { importFormat: 'ubs_csv' })).resolves.toMatchObject({
      importFormat: 'ubs_csv',
    });
    await expect(change(id, { importFormat: null })).resolves.toMatchObject({ importFormat: null });

    const changes = (await listHistory(t.ctx, { entityType: 'account' }))
      .filter((entry) => entry.field === 'importFormat')
      .map(({ before, after }) => ({ before, after }));
    // Newest first
    expect(changes.slice(0, 3)).toEqual([
      { before: 'ubs_csv', after: null },
      { before: 'camt053', after: 'ubs_csv' },
      { before: null, after: 'camt053' },
    ]);
  });

  it("can't change once an Import has added a Transaction, until every Import is undone", async () => {
    const { id } = await account('ubs_csv');
    await addManualTransaction(id);
    const october = await importFixture(id, UBS_OCTOBER);
    const overlap = await importFixture(id, UBS_OVERLAP);
    const locked =
      "The Import format can't change once an Import has added Transactions to the Account";

    await expect(change(id, { importFormat: 'camt053' })).rejects.toThrow(locked);
    await expect(change(id, { importFormat: null })).rejects.toThrow(locked);

    await undoImport(t.ctx, overlap.id);
    await expect(change(id, { importFormat: 'camt053' })).rejects.toThrow(locked);

    await undoImport(t.ctx, october.id);
    await expect(change(id, { importFormat: 'camt053' })).resolves.toMatchObject({
      importFormat: 'camt053',
    });
  });
});

describe('an Import preview made before the Import format changed', () => {
  const stale =
    "The Account's Import format has changed since this preview was made. Upload the file again.";

  it.each([
    ['changed to another format', 'cler_csv'],
    ['removed', null],
  ] as const)(
    'is neither shown nor committed once the format is %s, and can be discarded',
    async (_case, importFormat) => {
      const { id } = await account('ubs_csv');
      await addManualTransaction(id);
      const preview = await previewFixture(id, UBS_OCTOBER);

      await change(id, { importFormat });

      await expect(getImportPreview(t.ctx, preview.id)).rejects.toThrow(stale);
      await expect(commitImport(t.ctx, { previewId: preview.id })).rejects.toThrow(stale);
      await expect(listImports(t.ctx, id)).resolves.toEqual([]);
      await expect(discardImport(t.ctx, preview.id)).resolves.toBeUndefined();
    },
  );

  it('is committed as before when the Account changes but its format does not', async () => {
    const { id } = await account('ubs_csv');
    const preview = await previewFixture(id, UBS_OCTOBER);

    await change(id, { name: 'UBS renamed' });

    await expect(getImportPreview(t.ctx, preview.id)).resolves.toMatchObject({ id: preview.id });
    await expect(commitImport(t.ctx, { previewId: preview.id })).resolves.toMatchObject({
      importFormat: 'ubs_csv',
    });
  });
});

describe("an Account's Currency", () => {
  const locked = "The Currency can't change once the Account has Transactions";

  it("can't change once the Account has a Manual transaction", async () => {
    const { id } = await account(null);
    await addManualTransaction(id);

    await expect(change(id, { currency: 'EUR' })).rejects.toThrow(locked);
  });

  it("can't change once the Account has an imported Transaction", async () => {
    const { id } = await account('ubs_csv');
    await importFixture(id, UBS_OCTOBER);

    await expect(change(id, { currency: 'EUR' })).rejects.toThrow(locked);
  });
});
