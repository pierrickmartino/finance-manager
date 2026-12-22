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
import { checkCompleteness } from '../completeness';
import { createManualTransaction } from '../transactions/manual';
import { commitImport, previewImport, type Import, type ImportPreview, type UploadedFile } from '.';

const t = setupTestDatabase();

const FIXTURES = path.join(import.meta.dirname, '../../../../test/fixtures/import');
const FIRST_BILL = 'viseca/Last_Bill-2025-10-24-to-2025-11-23.csv';
const NEXT_BILL = 'viseca/Last_Bill-2025-11-24-to-2025-12-23.csv';
const OVERLAPPING_BILL = 'viseca/Bill-2025-11-10-to-2025-12-09.csv';
const LATE_ROW_BILL = 'viseca/Last_Bill-2025-12-24-to-2026-01-23.csv';

function fixture(name: string): UploadedFile {
  return { fileName: path.basename(name), content: readFileSync(path.join(FIXTURES, name)) };
}

async function importFixture(account: Account, name: string): Promise<Import> {
  const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(name) });
  return commitImport(t.ctx, { previewId: preview.id });
}

async function visecaAccount(overrides: Partial<AccountInput> = {}): Promise<Account> {
  const bank = await createBank(t.ctx, { name: 'Viseca', website: 'viseca.ch' });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Viseca card',
    currency: 'CHF',
    iban: null,
    kind: 'credit_card',
    importFormat: 'viseca_csv',
    openingBalanceMinor: 0,
    ...overrides,
  });
}

function entryOf(preview: ImportPreview, bankReference: string) {
  const entry = preview.entries.find((e) => e.bankReference === bankReference);
  if (!entry) throw new Error(`No entry ${bankReference}`);
  return entry;
}

describe('preview an Import (Viseca CSV)', () => {
  it('reads each booked row, purchases as money out and refunds and payments as money in', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FIRST_BILL) });

    expect(
      preview.entries.map((e) => [e.bookingDate, e.valueDate, e.amountMinor, e.bankReference]),
    ).toEqual([
      ['2025-10-26', '2025-10-27', -5240, 'TRX2025102700000100001'],
      ['2025-10-29', '2025-10-24', 125000, 'TRX2025102900000100002'],
      ['2025-11-01', '2025-11-03', -1085, 'TRX2025110300000100003'],
      ['2025-11-03', '2025-11-04', -89900, 'TRX2025110400000100004'],
      ['2025-11-07', '2025-10-24', 14990, 'TRX2025111000000100005'],
      ['2025-11-14', '2025-11-15', -6430, 'TRX2025111500000100006'],
      ['2025-11-20', '2025-11-21', -1990, 'TRX2025112100000100008'],
    ]);
  });

  it("describes each row by the bank's text, merchant place and foreign amount, and names the merchant", async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FIRST_BILL) });

    expect(
      preview.entries.map((e) => [e.bankReference, e.rawDescription, e.counterpartyName]),
    ).toEqual([
      ['TRX2025102700000100001', 'MIGROS EXEMPLE ZUERICH · Zürich, CHE', 'Migros Exemple'],
      ['TRX2025102900000100002', 'Votre paiement - Merci', null],
      [
        'TRX2025110300000100003',
        'MUSEUM SHOP EXEMPLE · Boston, USA · 12.50 USD',
        'Museum Shop Exemple',
      ],
      ['TRX2025110400000100004', 'Brico Exemple Lausanne', 'Brico Exemple'],
      ['TRX2025111000000100005', 'www.electro-exemple.ch', 'Electro Exemple'],
      ['TRX2025111500000100006', 'NUTRI EXEMPLE · Nicosia, CYP', 'Nutri Exemple'],
      ['TRX2025112100000100008', 'Streaming Exemple', 'Streaming Exemple'],
    ]);
    expect(entryOf(preview, 'TRX2025110300000100003')).toMatchObject({
      currency: 'CHF',
      counterpartyIban: null,
      paymentReference: null,
      runningBalanceMinor: null,
      fingerprint: 'TRX2025110300000100003',
    });
  });
});

describe('what a Viseca bill holds and leaves out', () => {
  it('books the charged Amount even when the same-currency OriginalAmount differs', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FIRST_BILL) });

    // NUTRI EXEMPLE: Amount 64.300 CHF, OriginalAmount 62.950 CHF.
    expect(entryOf(preview, 'TRX2025111500000100006').amountMinor).toBe(-6430);
  });

  it('leaves out a row that is not BOOKED', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FIRST_BILL) });

    expect(preview.counts.total).toBe(7);
    expect(preview.entries.map((e) => e.bankReference)).not.toContain('TRX2025112300000100007');
  });

  it('ignores the currency of a row that is not BOOKED', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      ...visecaFile(
        'TRX1,4123,2025-11-02 10:00:00,2025-11-03 00:00:00,15.000,CHF,15.000,CHF,Shop,,,BOOKED,SHOP,merchant,1.000000',
        'TRX2,4123,2025-11-04 10:00:00,,20.000,EUR,20.000,EUR,Shop,,,PENDING,SHOP,merchant,1.000000',
      ),
    });

    expect(preview.statement.currency).toBe('CHF');
    expect(preview.entries.map((e) => [e.bankReference, e.amountMinor])).toEqual([['TRX1', -1500]]);
  });

  it('accepts a bill without IBAN or balances', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FIRST_BILL) });

    expect(preview.statement).toMatchObject({
      currency: 'CHF',
      openingBalanceMinor: null,
      closingBalanceMinor: null,
    });
    expect(preview.counts.new).toBe(7);
  });
});

describe("a Viseca bill's statement period", () => {
  it("is the file name's dates", async () => {
    const account = await visecaAccount();

    const imported = await importFixture(account, FIRST_BILL);

    expect([imported.statementFrom, imported.statementTo]).toEqual(['2025-10-24', '2025-11-23']);
  });

  it('is read from the end of the name when the upload carries a prefix', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      ...fixture(NEXT_BILL),
      fileName: '1764841200-Last_Bill-2025-11-24-to-2025-12-23.csv',
    });

    expect([preview.statement.from, preview.statement.to]).toEqual(['2025-11-24', '2025-12-23']);
  });

  it('widens to cover a row dated before its start or after its end', async () => {
    const account = await visecaAccount();
    const rows = [
      'TRX1,4123,2025-11-22 10:00:00,2025-11-23 00:00:00,15.000,CHF,15.000,CHF,Early,,,BOOKED,EARLY,merchant,1.000000',
      'TRX2,4123,2025-12-01 10:00:00,2025-12-02 00:00:00,25.000,CHF,25.000,CHF,Middle,,,BOOKED,MIDDLE,merchant,1.000000',
      'TRX3,4123,2025-12-26 10:00:00,2025-12-27 00:00:00,35.000,CHF,35.000,CHF,Late,,,BOOKED,LATE,merchant,1.000000',
    ];

    const before = await previewImport(t.ctx, {
      accountId: account.id,
      ...visecaFile(rows[0]!, rows[1]!),
      fileName: 'Last_Bill-2025-11-24-to-2025-12-23.csv',
    });
    const after = await previewImport(t.ctx, {
      accountId: account.id,
      ...visecaFile(rows[1]!, rows[2]!),
      fileName: 'Last_Bill-2025-11-24-to-2025-12-23.csv',
    });

    expect([before.statement.from, before.statement.to]).toEqual(['2025-11-22', '2025-12-23']);
    expect([after.statement.from, after.statement.to]).toEqual(['2025-11-24', '2025-12-26']);
  });

  it('starts at a late-booked row dated before the bill and imports it', async () => {
    const account = await visecaAccount();
    await importFixture(account, FIRST_BILL);
    await importFixture(account, NEXT_BILL);

    const imported = await importFixture(account, LATE_ROW_BILL);

    // TRX2025122900000100012 is dated 2025-12-22, two days before the name's 2025-12-24.
    expect(imported).toMatchObject({
      addedCount: 3,
      statementFrom: '2025-12-22',
      statementTo: '2026-01-23',
    });
  });

  it('spans the first and last row dates when the file was renamed, and imports normally', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      ...fixture(FIRST_BILL),
      fileName: 'viseca-november.csv',
    });
    const imported = await commitImport(t.ctx, { previewId: preview.id });

    expect([preview.statement.from, preview.statement.to]).toEqual(['2025-10-26', '2025-11-20']);
    expect(imported).toMatchObject({
      addedCount: 7,
      statementFrom: '2025-10-26',
      statementTo: '2025-11-20',
    });
  });

  it('spans the row dates when the name holds impossible or reversed dates', async () => {
    const account = await visecaAccount();
    const names = [
      'Last_Bill-2025-10-24-to-2025-11-31.csv',
      'Last_Bill-2025-11-23-to-2025-10-24.csv',
    ];

    const previews = await Promise.all(
      names.map((fileName) =>
        previewImport(t.ctx, { accountId: account.id, ...fixture(FIRST_BILL), fileName }),
      ),
    );

    expect(previews.map((p) => [p.statement.from, p.statement.to])).toEqual([
      ['2025-10-26', '2025-11-20'],
      ['2025-10-26', '2025-11-20'],
    ]);
  });

  it('leaves no Gap between back-to-back bills', async () => {
    const account = await visecaAccount();
    await importFixture(account, FIRST_BILL);
    await importFixture(account, NEXT_BILL);

    const [entry] = await checkCompleteness(t.ctx, { today: '2025-12-24' });

    expect(entry).toMatchObject({ dataStart: '2025-10-24', dataEnd: '2025-12-23', problems: [] });
  });
});

describe('deduplicate by TransactionId (Viseca CSV)', () => {
  it('re-importing the same bill adds nothing', async () => {
    const account = await visecaAccount();
    await importFixture(account, FIRST_BILL);

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FIRST_BILL) });

    expect(preview.counts).toEqual({ total: 7, new: 0, duplicate: 7, nearDuplicate: 0 });
    const again = await commitImport(t.ctx, { previewId: preview.id });
    expect(again).toMatchObject({ addedCount: 0, duplicateCount: 7 });
  });

  it('an overlapping bill adds only its new rows, including one booked since the last bill', async () => {
    const account = await visecaAccount();
    await importFixture(account, FIRST_BILL);

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      ...fixture(OVERLAPPING_BILL),
    });

    expect(preview.counts).toEqual({ total: 6, new: 4, duplicate: 2, nearDuplicate: 0 });
    expect(preview.entries.filter((e) => e.status === 'new').map((e) => e.bankReference)).toEqual([
      'TRX2025112300000100007',
      'TRX2025112800000100009',
      'TRX2025112900000100010',
      'TRX2025120500000100011',
    ]);
    expect(entryOf(preview, 'TRX2025120500000100011').rawDescription).toBe(
      'LIBRAIRIE EXEMPLE · Annecy, FRA · 49.90 EUR',
    );
  });
});

describe("a Viseca card's balance", () => {
  it('starts from minus the debt before the first bill and follows each imported bill', async () => {
    const account = await visecaAccount({
      openingBalanceMinor: -125000,
      openingDate: '2025-10-01',
    });

    await importFixture(account, FIRST_BILL);
    expect((await getAccount(t.ctx, account.id)).balanceMinor).toBe(-89655);

    await importFixture(account, OVERLAPPING_BILL);
    expect((await getAccount(t.ctx, account.id)).balanceMinor).toBe(-14445);
  });
});

describe('a Viseca card with Transactions', () => {
  it("can't change its Import format any more", async () => {
    const account = await visecaAccount();
    await importFixture(account, FIRST_BILL);
    const { bankId, name, currency, iban, kind, openingBalanceMinor, openingDate } =
      await getAccount(t.ctx, account.id);
    const current = { bankId, name, currency, iban, kind, openingBalanceMinor, openingDate };

    await expect(
      updateAccount(t.ctx, account.id, { ...current, importFormat: 'ubs_csv' }),
    ).rejects.toThrow(
      "The Import format can't change once an Import has added Transactions to the Account",
    );
    await expect(
      updateAccount(t.ctx, account.id, { ...current, importFormat: 'viseca_csv', name: 'Visa' }),
    ).resolves.toMatchObject({ name: 'Visa', importFormat: 'viseca_csv' });
  });
});

describe('the bill payment', () => {
  it('is suggested as a Transfer candidate with the matching debit on a current Account', async () => {
    const bank = await createBank(t.ctx, { name: 'Banque Exemple' });
    const current = await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Compte courant',
      currency: 'CHF',
      kind: 'current',
      openingBalanceMinor: 500000,
    });
    await createManualTransaction(t.ctx, {
      accountId: current.id,
      bookingDate: '2025-10-28',
      amountMinor: -125000,
      description: 'Viseca bill',
    });
    const card = await visecaAccount();

    const preview = await previewImport(t.ctx, { accountId: card.id, ...fixture(FIRST_BILL) });

    expect(
      entryOf(preview, 'TRX2025102900000100002').transferCandidates.map((candidate) => ({
        accountName: candidate.transaction.accountName,
        amountMinor: candidate.transaction.amountMinor,
        bookingDate: candidate.transaction.bookingDate,
      })),
    ).toEqual([{ accountName: 'Compte courant', amountMinor: -125000, bookingDate: '2025-10-28' }]);
  });
});

const HEADER =
  'TransactionId,CardId,Date,ValutaDate,Amount,Currency,OriginalAmount,OriginalCurrency,MerchantName,MerchantPlace,MerchantCountry,StateType,Details,Type,Exchange Rate';

/** A Viseca file with the real header (and a BOM) around the given rows. */
function visecaFile(...rows: string[]): UploadedFile {
  const text = `\uFEFF${[HEADER, ...rows, ''].join('\r\n')}`;
  return { fileName: 'made-up.csv', content: new TextEncoder().encode(text) };
}

describe('tolerant Viseca CSV reading', () => {
  it('honours double quotes, a BOM and CRLF line endings', async () => {
    const account = await visecaAccount();

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      ...visecaFile(
        'TRX1,4123,2025-11-02 10:00:00,2025-11-03 00:00:00,15.000,CHF,15.000,CHF,"Shop, ""The"" One",,,BOOKED,"SHOP, THE ONE",merchant,1.000000',
      ),
    });

    expect(
      preview.entries.map((e) => [e.amountMinor, e.rawDescription, e.counterpartyName]),
    ).toEqual([[-1500, 'SHOP, THE ONE', 'Shop, "The" One']]);
  });
});

describe('rejected Viseca uploads', () => {
  it('rejects a file with no rows', async () => {
    const account = await visecaAccount();

    await expect(previewImport(t.ctx, { accountId: account.id, ...visecaFile() })).rejects.toThrow(
      "This file doesn't match the Account's Import format (Viseca CSV): it has no rows",
    );
  });

  it('names the row and the field that cannot be read', async () => {
    const account = await visecaAccount();

    await expect(
      previewImport(t.ctx, {
        accountId: account.id,
        ...visecaFile(
          'TRX9,4123,2025-11-02 10:00:00,2025-11-03 00:00:00,15.001,CHF,15.001,CHF,Shop,,,BOOKED,SHOP,merchant,1.000000',
        ),
      }),
    ).rejects.toThrow('Row TRX9: Amount "15.001" is not an amount');
  });

  it('rejects a damaged amount with more than one decimal point', async () => {
    const account = await visecaAccount();

    await expect(
      previewImport(t.ctx, {
        accountId: account.id,
        ...visecaFile(
          'TRX9,4123,2025-11-02 10:00:00,2025-11-03 00:00:00,15.000.50,CHF,15.000,CHF,Shop,,,BOOKED,SHOP,merchant,1.000000',
        ),
      }),
    ).rejects.toThrow('Row TRX9: Amount "15.000.50" is not an amount');
  });

  it('rejects a file that is not a Viseca CSV', async () => {
    const account = await visecaAccount();

    await expect(
      previewImport(t.ctx, { accountId: account.id, ...fixture('ubs/ubs-chf-2025-10.csv') }),
    ).rejects.toThrow(
      'This file doesn\'t match the Account\'s Import format (Viseca CSV): the column "TransactionId" is missing',
    );
  });
});
