import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import {
  createAccount,
  getAccount,
  updateAccount,
  type Account,
  type AccountInput,
} from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { listHistory } from '../history';
import { createPayee } from '../payees';
import { createRule } from '../rules';
import { createTag } from '../tags';
import { editClassification, getClassification, getTransaction } from '../transactions';
import {
  createManualTransaction,
  deleteManualTransaction,
  listManualTransactions,
  updateManualTransaction,
} from '../transactions/manual';
import { splitTransaction } from '../transactions/split';
import { linkTransfer } from '../transfers';
import { transactionSide } from '../transfers/sides';
import type { Transaction } from '../transactions/model';
import {
  commitImport,
  getImport,
  getImportPreview,
  listImports,
  listImportTransactions,
  previewImport,
  undoImport,
  type ImportPreview,
  type ManualMatchDecision,
} from '.';

const t = setupTestDatabase();

const FIXTURES = path.join(import.meta.dirname, '../../../../test/fixtures/import');
const UBS_OCTOBER = 'ubs/ubs-chf-2025-10.csv';
/** The Télécom row of the October file: -64.90 booked on 2025-10-15. */
const TELECOM = '9930288TI0000107';
const TELECOM_MINOR = -6490;

/** An Account kept by hand from the start of October, with the file's opening balance. */
async function ubsAccount(overrides: Partial<AccountInput> = {}): Promise<Account> {
  const bank = await createBank(t.ctx, { name: 'UBS' });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name: 'UBS current',
    currency: 'CHF',
    iban: 'CH6900235235123456010',
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 845035,
    openingDate: '2025-10-01',
    ...overrides,
  });
}

function typed(
  account: Account,
  bookingDate: string,
  amountMinor = TELECOM_MINOR,
  description = 'Phone bill',
): Promise<Transaction> {
  return createManualTransaction(t.ctx, {
    accountId: account.id,
    bookingDate,
    amountMinor,
    description,
  });
}

function previewFile(account: Account, name = UBS_OCTOBER): Promise<ImportPreview> {
  return previewImport(t.ctx, {
    accountId: account.id,
    fileName: path.basename(name),
    content: readFileSync(path.join(FIXTURES, name)),
  });
}

function entryOf(preview: ImportPreview, bankReference: string) {
  const entry = preview.entries.find((e) => e.bankReference === bankReference);
  if (!entry) throw new Error(`No entry ${bankReference}`);
  return entry;
}

describe('Manual matches of a previewed Import', () => {
  it('lists the Manual transactions of the same amount at most 5 days away, nearest date first', async () => {
    const account = await ubsAccount();
    const fiveBefore = await typed(account, '2025-10-10');
    const oneAfter = await typed(account, '2025-10-16');
    const sameDay = await typed(account, '2025-10-15');
    await typed(account, '2025-10-09');
    await typed(account, '2025-10-21');
    await typed(account, '2025-10-15', TELECOM_MINOR - 1);
    const other = await createAccount(t.ctx, {
      bankId: account.bankId,
      name: 'Other',
      currency: 'CHF',
      kind: 'current',
      openingBalanceMinor: 0,
    });
    await typed(other, '2025-10-15');

    const preview = await previewFile(account);

    expect(entryOf(preview, TELECOM)).toMatchObject({
      status: 'manual_match',
      manualMatches: [sameDay, oneAfter, fiveBefore],
      nearDuplicates: [],
    });
    const others = preview.entries.filter((entry) => entry.bankReference !== TELECOM);
    expect(others.every((entry) => entry.status === 'new')).toBe(true);
    expect(others.every((entry) => entry.manualMatches.length === 0)).toBe(true);
  });
});

/** Commits the October file with one choice for the Télécom row. */
async function commitTelecom(account: Account, decision: ManualMatchDecision) {
  const preview = await previewFile(account);
  return commitImport(t.ctx, {
    previewId: preview.id,
    manualMatchDecisions: { [TELECOM]: decision },
  });
}

/** The October file's closing balance: every row counted once. */
const CLOSING_MINOR = 1290305;

describe('commit an Import with Manual matches', () => {
  it('is refused while a row with a Manual match has no choice, and saves nothing', async () => {
    const account = await ubsAccount();
    await typed(account, '2025-10-14');
    const preview = await previewFile(account);

    await expect(commitImport(t.ctx, { previewId: preview.id })).rejects.toThrow(
      'Choose Link, Add as new or Skip for every row that may be a Manual transaction (1 left)',
    );

    expect(await listImports(t.ctx, account.id)).toEqual([]);
  });

  it('links the row: the same Transaction becomes imported, with the bank fields of the row', async () => {
    const account = await ubsAccount();
    const manual = await typed(account, '2025-10-14');

    const committed = await commitTelecom(account, { link: manual.id });

    expect(committed).toMatchObject({ addedCount: 13, linkedCount: 1, duplicateCount: 0 });
    expect(await getTransaction(t.ctx, manual.id)).toMatchObject({
      isManual: false,
      importId: committed.id,
      fingerprint: TELECOM,
      bankReference: TELECOM,
      bookingDate: '2025-10-15',
      valueDate: '2025-10-15',
      amountMinor: TELECOM_MINOR,
      counterpartyName: 'Télécom Exemple SA, Case postale, 1000 Lausanne',
    });
    expect((await getTransaction(t.ctx, manual.id)).rawDescription).toContain('Télécom Exemple');
    expect(await listImportTransactions(t.ctx, committed.id)).toHaveLength(14);
    expect(await listManualTransactions(t.ctx, account.id)).toEqual([]);
    expect((await getAccount(t.ctx, account.id)).balanceMinor).toBe(CLOSING_MINOR);
    const history = await listHistory(t.ctx, { entityId: manual.id });
    expect(history).toContainEqual(
      expect.objectContaining({
        actorType: 'import',
        actorId: committed.id,
        field: 'bookingDate',
        before: '2025-10-14',
        after: '2025-10-15',
      }),
    );
  });

  it('adds the row next to the Manual transaction, or skips it, as chosen', async () => {
    const account = await ubsAccount();
    const manual = await typed(account, '2025-10-14');
    const skipped = await commitTelecom(account, 'skip');
    expect(skipped).toMatchObject({ addedCount: 13, linkedCount: 0, duplicateCount: 1 });

    const added = await commitTelecom(account, 'add');

    expect(added).toMatchObject({ addedCount: 1, linkedCount: 0, duplicateCount: 13 });
    expect(await getTransaction(t.ctx, manual.id)).toMatchObject(manual);
    expect((await getAccount(t.ctx, account.id)).balanceMinor).toBe(CLOSING_MINOR + TELECOM_MINOR);
  });

  it('recognises a linked row as a duplicate when the file is imported again', async () => {
    const account = await ubsAccount();
    const manual = await typed(account, '2025-10-14');
    const committed = await commitTelecom(account, { link: manual.id });

    const again = await previewFile(account);

    expect(again.counts).toMatchObject({ total: 14, new: 0, duplicate: 14 });
    expect(again.reconciliation.status).toBe('ok');
    expect(await getImport(t.ctx, committed.id)).toEqual(committed);
  });
});

describe('classification of a linked Transaction', () => {
  async function targets() {
    const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
    const [phone, internet] = [
      await createCategory(t.ctx, { groupId: group.id, name: 'Phone' }),
      await createCategory(t.ctx, { groupId: group.id, name: 'Internet' }),
    ];
    const payee = await createPayee(t.ctx, 'Telco');
    const [family, monthly] = [await createTag(t.ctx, 'family'), await createTag(t.ctx, 'monthly')];
    return { phone, internet, payee, family, monthly };
  }

  /** A Rule on the bank's own text, which no typed description matches. */
  const telecomRule = (actions: Parameters<typeof createRule>[1]['actions']) =>
    createRule(t.ctx, {
      name: 'Telecom',
      conditions: [
        { type: 'text', field: 'counterparty', operator: 'contains', value: 'telecom exemple' },
      ],
      actions,
    });

  it('is kept, and Rules fill only what is empty', async () => {
    const account = await ubsAccount();
    const { phone, internet, payee, family, monthly } = await targets();
    const manual = await typed(account, '2025-10-14');
    await editClassification(t.ctx, manual.id, { categoryId: phone.id, tagIds: [family.id] });
    await telecomRule({ payeeId: payee.id, categoryId: internet.id, tagIds: [monthly.id] });

    await commitTelecom(account, { link: manual.id });

    expect(await getClassification(t.ctx, manual.id)).toMatchObject({
      payee: { name: 'Telco' },
      category: { name: 'Phone' },
      tags: [{ name: 'family', source: 'manual' }],
    });
  });

  it('never has a Payee, Category or Tags set by a Rule replaced by another Rule', async () => {
    const account = await ubsAccount();
    const { phone, internet, payee, family, monthly } = await targets();
    await createRule(t.ctx, {
      name: 'Typed',
      conditions: [{ type: 'text', field: 'description', operator: 'contains', value: 'phone' }],
      actions: { categoryId: phone.id, tagIds: [family.id] },
    });
    const manual = await typed(account, '2025-10-14');
    await telecomRule({ payeeId: payee.id, categoryId: internet.id, tagIds: [monthly.id] });

    await commitTelecom(account, { link: manual.id });

    expect(await getClassification(t.ctx, manual.id)).toMatchObject({
      payee: { name: 'Telco' },
      category: { name: 'Phone' },
      tags: [{ name: 'family', source: 'rule' }],
    });
  });

  it('keeps its Split', async () => {
    const account = await ubsAccount();
    const { phone, internet } = await targets();
    const manual = await typed(account, '2025-10-14');
    await splitTransaction(t.ctx, manual.id, [
      { amountMinor: TELECOM_MINOR + 2000, categoryId: phone.id },
      { amountMinor: -2000, categoryId: internet.id, note: 'fibre' },
    ]);
    const before = await getClassification(t.ctx, manual.id);
    await telecomRule({ categoryId: internet.id });

    await commitTelecom(account, { link: manual.id });

    expect(await getClassification(t.ctx, manual.id)).toEqual(before);
  });

  it('keeps its Transfer, takes no Category, and ignores a Transfer candidate of the row', async () => {
    const account = await ubsAccount();
    const { internet } = await targets();
    const savings = await createAccount(t.ctx, {
      bankId: account.bankId,
      name: 'Savings',
      currency: 'CHF',
      kind: 'savings',
      openingBalanceMinor: 0,
    });
    const manual = await typed(account, '2025-10-14');
    const deposit = await typed(savings, '2025-10-14', -TELECOM_MINOR);
    const candidate = await typed(savings, '2025-10-15', -TELECOM_MINOR);
    const transfer = await linkTransfer(t.ctx, {
      sides: [transactionSide(manual.id), transactionSide(deposit.id)],
    });
    await telecomRule({ categoryId: internet.id });
    const preview = await previewFile(account);

    await commitImport(t.ctx, {
      previewId: preview.id,
      manualMatchDecisions: { [TELECOM]: { link: manual.id } },
      transferDecisions: { [TELECOM]: candidate.id },
    });

    const linked = await getTransaction(t.ctx, manual.id);
    expect(linked).toMatchObject({ isManual: false, transferId: transfer.id });
    expect((await getClassification(t.ctx, manual.id)).category).toBeNull();
    expect((await getTransaction(t.ctx, candidate.id)).transferId).toBeNull();
  });
});

describe('reconciliation with links', () => {
  /** The rent row: -2150.00 booked on 2025-10-01, the first day of the file. */
  const RENT = '9930274TI0000101';

  it('counts a linked Transaction once, on the bank date', async () => {
    const account = await ubsAccount({ openingDate: '2025-09-01' });
    const rent = await typed(account, '2025-09-29', -215000, 'Rent');
    const late = await typed(account, '2025-11-03', -500, 'Fee');
    const FEE = '9930304TI0000114';

    const preview = await previewFile(account);
    expect(preview.reconciliation).toMatchObject({
      status: 'mismatch',
      opening: { differenceMinor: -215000 },
    });

    const chosen = await getImportPreview(t.ctx, preview.id, {
      manualMatches: { [RENT]: { link: rent.id }, [FEE]: { link: late.id } },
    });
    expect(chosen.reconciliation).toMatchObject({
      status: 'ok',
      opening: { differenceMinor: 0 },
      closing: { differenceMinor: 0 },
    });
    const committed = await commitImport(t.ctx, {
      previewId: preview.id,
      manualMatchDecisions: { [RENT]: { link: rent.id }, [FEE]: { link: late.id } },
    });
    expect(committed.reconciliationStatus).toBe('ok');
  });

  it('shows the difference when a row is added next to its Manual transaction', async () => {
    const account = await ubsAccount();
    await typed(account, '2025-10-15');
    const preview = await previewFile(account);

    const { reconciliation } = await getImportPreview(t.ctx, preview.id, {
      manualMatches: { [TELECOM]: 'add' },
    });

    expect(reconciliation).toMatchObject({
      status: 'mismatch',
      closing: { differenceMinor: TELECOM_MINOR },
    });
  });
});

describe('links refused on commit', () => {
  it('refuses a malformed choice with the same message in the outcome and on commit', async () => {
    const account = await ubsAccount();
    await typed(account, '2025-10-14');
    const preview = await previewFile(account);
    const malformed = { [TELECOM]: { link: 'not-an-id' } };
    const refusal = 'A choice for a possible Manual transaction is not valid. Reload the page';

    await expect(getImportPreview(t.ctx, preview.id, { manualMatches: malformed })).rejects.toThrow(
      refusal,
    );
    await expect(
      commitImport(t.ctx, { previewId: preview.id, manualMatchDecisions: malformed }),
    ).rejects.toThrow(refusal);
  });

  it('refuses a Manual transaction that is gone, or edited so that it no longer matches', async () => {
    const account = await ubsAccount();
    const manual = await typed(account, '2025-10-14');
    const preview = await previewFile(account);
    const commit = () =>
      commitImport(t.ctx, {
        previewId: preview.id,
        manualMatchDecisions: { [TELECOM]: { link: manual.id } },
      });
    const refusal = 'is gone or no longer matches it';

    const edited = { description: 'Phone bill', amountMinor: TELECOM_MINOR };
    await updateManualTransaction(t.ctx, manual.id, { ...edited, bookingDate: '2025-10-09' });
    await expect(commit()).rejects.toThrow(refusal);
    await updateManualTransaction(t.ctx, manual.id, {
      ...edited,
      bookingDate: '2025-10-14',
      amountMinor: -6500,
    });
    await expect(commit()).rejects.toThrow(refusal);
    await deleteManualTransaction(t.ctx, manual.id);
    await expect(commit()).rejects.toThrow(refusal);

    expect(await listImports(t.ctx, account.id)).toEqual([]);
  });

  it('never adds a row the user skipped, even once its Manual transaction is gone', async () => {
    const account = await ubsAccount();
    const manual = await typed(account, '2025-10-14');
    const preview = await previewFile(account);
    await deleteManualTransaction(t.ctx, manual.id);

    const committed = await commitImport(t.ctx, {
      previewId: preview.id,
      manualMatchDecisions: { [TELECOM]: 'skip' },
    });

    expect(committed.addedCount).toBe(13);
  });

  it('links a Manual transaction to one row only', async () => {
    const account = await ubsAccount();
    // Two identical coffees in the file, one typed
    const [first, second] = ['9930297TI0000110', '9930297TI0000111'] as const;
    const coffee = await typed(account, '2025-10-24', -450, 'Coffee');
    const preview = await previewFile(account);
    expect(entryOf(preview, first).manualMatches).toEqual([coffee]);
    expect(entryOf(preview, second).manualMatches).toEqual([coffee]);

    await expect(
      commitImport(t.ctx, {
        previewId: preview.id,
        manualMatchDecisions: { [first]: { link: coffee.id }, [second]: { link: coffee.id } },
      }),
    ).rejects.toThrow('is linked to more than one row');

    const committed = await commitImport(t.ctx, {
      previewId: preview.id,
      manualMatchDecisions: { [first]: { link: coffee.id }, [second]: 'add' },
    });
    expect(committed).toMatchObject({ addedCount: 13, linkedCount: 1 });
  });

  it('refuses a link that would book the Transaction before the opening date', async () => {
    const account = await ubsAccount({ openingDate: '2025-10-16' });
    const manual = await typed(account, '2025-10-16');

    await expect(commitTelecom(account, { link: manual.id })).rejects.toThrow(
      "This Account's opening balance is dated 2025-10-16 and already includes everything before",
    );
  });
});

describe('near-duplicates next to Manual matches', () => {
  it('keeps the keep or skip choice when the look-alike is an imported Transaction', async () => {
    const account = await ubsAccount();
    await commitImport(t.ctx, { previewId: (await previewFile(account)).id });
    const text = readFileSync(path.join(FIXTURES, UBS_OCTOBER), 'utf8');
    const renumbered = await previewImport(t.ctx, {
      accountId: account.id,
      fileName: 'renumbered.csv',
      content: new TextEncoder().encode(text.replace(TELECOM, '9930288TI0000999')),
    });

    expect(entryOf(renumbered, '9930288TI0000999')).toMatchObject({
      status: 'near_duplicate',
      manualMatches: [],
    });
    const kept = await getImportPreview(t.ctx, renumbered.id, {
      nearDuplicates: { '9930288TI0000999': 'keep' },
    });
    expect(kept.reconciliation.closing?.differenceMinor).toBe(TELECOM_MINOR);
    const committed = await commitImport(t.ctx, { previewId: renumbered.id });
    expect(committed).toMatchObject({ addedCount: 0, linkedCount: 0, duplicateCount: 14 });
  });
});

describe('Manual matches in another Import format', () => {
  it('links a row of an OFX file', async () => {
    const account = await ubsAccount({
      name: 'Crédit Agricole',
      currency: 'EUR',
      iban: 'FR7618206004006123456789050',
      importFormat: 'ofx',
    });
    const manual = await typed(account, '2025-10-04', -3890, 'Electricity');
    const preview = await previewFile(account, 'credit-agricole/ca-eur-2025-10.ofx');

    await commitImport(t.ctx, {
      previewId: preview.id,
      manualMatchDecisions: { '2510030000001': { link: manual.id } },
    });

    expect(await getTransaction(t.ctx, manual.id)).toMatchObject({
      isManual: false,
      bookingDate: '2025-10-03',
      fingerprint: '2510030000001',
    });
  });
});

describe('undo an Import with links', () => {
  it('turns linked Transactions back into what was typed, and deletes the added ones', async () => {
    const account = await ubsAccount();
    const manual = await createManualTransaction(t.ctx, {
      accountId: account.id,
      bookingDate: '2025-10-14',
      amountMinor: TELECOM_MINOR,
      description: 'Phone bill',
      counterpartyName: 'Telco',
    });
    const committed = await commitTelecom(account, { link: manual.id });

    const undone = await undoImport(t.ctx, committed.id);

    expect(undone.undoneAt).not.toBeNull();
    expect(await listManualTransactions(t.ctx, account.id)).toEqual([manual]);
    expect(await listImportTransactions(t.ctx, committed.id)).toEqual([]);
    expect(await getAccount(t.ctx, account.id)).toMatchObject({
      openingBalanceMinor: 845035,
      openingDate: '2025-10-01',
      balanceMinor: 845035 + TELECOM_MINOR,
    });
    const [importEntry] = await listHistory(t.ctx, { entityId: committed.id });
    const history = await listHistory(t.ctx, { entityId: manual.id });
    expect(history).toContainEqual(
      expect.objectContaining({
        batchId: importEntry!.batchId,
        actorType: 'manual',
        field: 'rawDescription',
        after: 'Phone bill',
      }),
    );
  });

  it('keeps the classification of that moment, and the row can be linked again', async () => {
    const account = await ubsAccount();
    const manual = await typed(account, '2025-10-14');
    const committed = await commitTelecom(account, { link: manual.id });
    const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
    const phone = await createCategory(t.ctx, { groupId: group.id, name: 'Phone' });
    await editClassification(t.ctx, manual.id, {
      payeeName: 'Telco',
      categoryId: phone.id,
      tagNames: ['family'],
      notes: 'October',
    });
    const classified = await getClassification(t.ctx, manual.id);

    await undoImport(t.ctx, committed.id);

    expect(await getClassification(t.ctx, manual.id)).toEqual(classified);
    const again = await commitTelecom(account, { link: manual.id });
    expect(again).toMatchObject({ addedCount: 13, linkedCount: 1 });
    await undoImport(t.ctx, again.id);
    expect(await getTransaction(t.ctx, manual.id)).toMatchObject({
      isManual: true,
      bookingDate: '2025-10-14',
      rawDescription: 'Phone bill',
    });
  });

  it('is refused while the typed date is before an opening date set since', async () => {
    // Typed on the 1st; the bank's first movement, linked to it, is of the 3rd
    const account = await ubsAccount({
      name: 'Crédit Agricole',
      currency: 'EUR',
      iban: 'FR7618206004006123456789050',
      importFormat: 'ofx',
    });
    const manual = await typed(account, '2025-10-01', -3890, 'Electricity');
    const preview = await previewFile(account, 'credit-agricole/ca-eur-2025-10.ofx');
    const committed = await commitImport(t.ctx, {
      previewId: preview.id,
      manualMatchDecisions: { '2510030000001': { link: manual.id } },
    });
    const { bankId, name, currency, iban, kind, importFormat, openingBalanceMinor } = account;
    const settings = { bankId, name, currency, iban, kind, importFormat, openingBalanceMinor };
    await updateAccount(t.ctx, account.id, { ...settings, openingDate: '2025-10-03' });

    await expect(undoImport(t.ctx, committed.id)).rejects.toThrow(
      "This Account's opening balance is dated 2025-10-03 and already includes everything before",
    );
    expect((await getImport(t.ctx, committed.id)).undoneAt).toBeNull();

    await updateAccount(t.ctx, account.id, { ...settings, openingDate: '2025-10-01' });
    await undoImport(t.ctx, committed.id);
    expect(await getTransaction(t.ctx, manual.id)).toMatchObject({
      isManual: true,
      bookingDate: '2025-10-01',
    });
  });
});

describe('bank fields of a linked Transaction', () => {
  it('can only change in the database by undoing its Import to exactly what was typed', async () => {
    const account = await ubsAccount();
    const manual = await typed(account, '2025-10-14');
    const committed = await commitTelecom(account, { link: manual.id });
    const revert = (bookingDate: string, extra = '') =>
      t.ctx.db.query(
        `UPDATE "transaction" SET is_manual = true, import_id = NULL, fingerprint = NULL,
           booking_date = $2, value_date = NULL, bank_reference = NULL,
           raw_description = 'Phone bill', counterparty_name = NULL, counterparty_iban = NULL,
           payment_reference = NULL, bundled_details = NULL ${extra}
         WHERE id = $1`,
        [manual.id, bookingDate],
      );
    const refusal = 'The bank fields of an imported Transaction cannot change';

    // The Import stands
    await expect(revert('2025-10-14')).rejects.toThrow(refusal);
    await t.ctx.db.query('UPDATE import SET undone_at = now() WHERE id = $1', [committed.id]);
    // Undone, but not to what was typed
    await expect(revert('2025-10-13')).rejects.toThrow(refusal);
    await expect(revert('2025-10-14', ', amount_minor = -1')).rejects.toThrow(refusal);
    await expect(
      t.ctx.db.query(`UPDATE "transaction" SET booking_date = '2025-10-14' WHERE id = $1`, [
        manual.id,
      ]),
    ).rejects.toThrow(refusal);
    // A Transaction the Import added was never typed
    const added = (await listImportTransactions(t.ctx, committed.id)).find(
      (transaction) => transaction.id !== manual.id,
    )!;
    await expect(
      t.ctx.db.query(
        `UPDATE "transaction" SET is_manual = true, import_id = NULL, fingerprint = NULL
         WHERE id = $1`,
        [added.id],
      ),
    ).rejects.toThrow(refusal);

    await expect(revert('2025-10-14')).resolves.toMatchObject({ rowCount: 1 });
  });
});
