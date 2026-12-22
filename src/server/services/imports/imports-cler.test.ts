import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createAccount, getAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { commitImport, previewImport, type Import, type ImportPreview, type UploadedFile } from '.';

const t = setupTestDatabase();

const FIXTURES = path.join(import.meta.dirname, '../../../../test/fixtures/import');
const FULL_EXPORT = 'cler/20251120_0915_mouvements.csv';
const OVERLAPPING_EXPORT = 'cler/20251210_1430_mouvements-overlap.csv';
const FOREIGN_BILL = 'viseca/Last_Bill-2025-10-24-to-2025-11-23.csv';

function fixture(name: string): UploadedFile {
  return { fileName: path.basename(name), content: readFileSync(path.join(FIXTURES, name)) };
}

const HEADER =
  "Date de comptabilisation;Type d'ordre;Libellé;Montant débité (CHF);Montant crédité (CHF);Solde (CHF)";

/** A Cler file with the real header around the given rows, newest first. */
function clerFile(rows: string[], fileName = 'made-up.csv'): UploadedFile {
  // Every character used here has the same code in Latin-1 and Windows-1252.
  return { fileName, content: Buffer.from([HEADER, ...rows, ''].join('\n'), 'latin1') };
}

async function previewRows(...rows: string[]): Promise<ImportPreview> {
  const account = await clerAccount();
  return previewImport(t.ctx, { accountId: account.id, ...clerFile(rows) });
}

async function importFixture(account: Account, name: string): Promise<Import> {
  const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(name) });
  return commitImport(t.ctx, { previewId: preview.id });
}

async function clerAccount(): Promise<Account> {
  const bank = await createBank(t.ctx, { name: 'Cler' });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Cler current',
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'cler_csv',
    openingBalanceMinor: 0,
  });
}

describe('preview an Import (Cler CSV)', () => {
  it('reads the rows oldest first, debits as money out, with the balance after each', async () => {
    const account = await clerAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FULL_EXPORT) });

    expect(
      preview.entries.map((e) => [e.bookingDate, e.amountMinor, e.runningBalanceMinor]),
    ).toEqual([
      ['2025-10-01', 150000, 150000],
      ['2025-10-05', -20000, 130000],
      ['2025-10-12', -135000, -5000],
      ['2025-10-12', 40000, 35000],
      ['2025-10-12', -1250, 33750],
      ['2025-10-12', -1250, 32500],
      ['2025-11-03', -500, 32000],
    ]);
    expect(preview.statement.currency).toBe('CHF');
  });

  it('describes each row by its order type and text, words cut at 65 characters joined', async () => {
    const account = await clerAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FULL_EXPORT) });

    expect(preview.entries.map((e) => e.rawDescription)).toEqual([
      'Crédit · Employeur Exemple SA Rue des Entreprises 12, 1200 Genève Salaire octobre 2025 selon décompte transmis séparément par le service des ressources humaines',
      'Paiement en Suisse via conseiller · Régie Exemple SA Avenue Fictive 3 1003 Lausanne Garantie de loyer',
      'Dauerauftrag · Miete Oktober für die Wohnung an der Musterstrasse 45 in 8000 Zürich, Überweisung an Muster Immobilien AG, Referenz des Mieters: Alex Muster, zweiter Stock links',
      'Crédit · Association "Les Amis" Exemple Remboursement; frais de course',
      'Achat TWINT · Café Exemple, Genève',
      'Achat TWINT · Café Exemple, Genève',
      'Prix des prestations · Frais de tenue de compte',
    ]);
  });

  it('joins only a line of exactly 65 characters to the next', async () => {
    const preview = await previewRows(
      `03.11.2025;Ordre;"${'a'.repeat(66)}\nfin";1.00;;-3.00`,
      `02.11.2025;Ordre;"${'a'.repeat(65)}\nfin";1.00;;-2.00`,
      `01.11.2025;Ordre;"${'a'.repeat(64)}\nfin";1.00;;-1.00`,
    );

    expect(preview.entries.map((e) => e.rawDescription)).toEqual([
      `Ordre · ${'a'.repeat(64)} fin`,
      `Ordre · ${'a'.repeat(65)}fin`,
      `Ordre · ${'a'.repeat(66)} fin`,
    ]);
  });

  it('counts a doubled quote as one character and keeps a space at the cut', async () => {
    const preview = await previewRows(
      `02.11.2025;Ordre;"${'a'.repeat(64)} \nfin";1.00;;-2.00`,
      `01.11.2025;Ordre;"""${'a'.repeat(63)}""\nfin";1.00;;-1.00`,
    );

    expect(preview.entries.map((e) => e.rawDescription)).toEqual([
      `Ordre · "${'a'.repeat(63)}"fin`,
      `Ordre · ${'a'.repeat(64)} fin`,
    ]);
  });

  it('turns every other line break into one space, whatever blanks surround it', async () => {
    const preview = await previewRows(
      `03.11.2025;Ordre;"${'a'.repeat(65)}\n\nfin";1.00;;-3.00`,
      '02.11.2025;Ordre;"Rue Fictive 3\n\n \nLausanne\n";1.00;;-2.00',
      '01.11.2025;Ordre;"Rue Fictive 3 \n Lausanne";1.00;;-1.00',
    );

    expect(preview.entries.map((e) => e.rawDescription)).toEqual([
      'Ordre · Rue Fictive 3 Lausanne',
      'Ordre · Rue Fictive 3 Lausanne',
      `Ordre · ${'a'.repeat(65)} fin`,
    ]);
  });

  it('describes a row without text by its order type alone', async () => {
    const preview = await previewRows('01.11.2025;Crédit;;;1.00;1.00');

    expect(preview.entries[0]).toMatchObject({ rawDescription: 'Crédit', counterpartyName: null });
  });

  it('names the counterparty of a credit and of a payment made by an adviser only', async () => {
    const account = await clerAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FULL_EXPORT) });

    expect(preview.entries.map((e) => e.counterpartyName)).toEqual([
      'Employeur Exemple SA',
      'Régie Exemple SA',
      null,
      'Association "Les Amis" Exemple',
      null,
      null,
      null,
    ]);
  });
});

describe("a Cler export's statement period", () => {
  it('runs from the oldest row to the export date in the file name', async () => {
    const account = await clerAccount();

    const preview = await previewImport(t.ctx, { accountId: account.id, ...fixture(FULL_EXPORT) });

    expect([preview.statement.from, preview.statement.to]).toEqual(['2025-10-01', '2025-11-20']);
  });

  it.each([
    ['the file was renamed', 'cler.csv'],
    ['the name holds an impossible date', '20251332_0915_mouvements.csv'],
    ['a row is newer than the export date', '20251015_0915_mouvements.csv'],
  ])('ends at the newest row when %s', async (_case, fileName) => {
    const account = await clerAccount();

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      ...fixture(FULL_EXPORT),
      fileName,
    });

    expect([preview.statement.from, preview.statement.to]).toEqual(['2025-10-01', '2025-11-03']);
  });
});

describe('reconcile a Cler export', () => {
  it('takes the opening and closing balances from the oldest and newest rows', async () => {
    const account = await clerAccount();

    const full = await previewImport(t.ctx, { accountId: account.id, ...fixture(FULL_EXPORT) });
    const later = await previewImport(t.ctx, {
      accountId: account.id,
      ...fixture(OVERLAPPING_EXPORT),
    });

    expect(full.statement).toMatchObject({ openingBalanceMinor: 0, closingBalanceMinor: 32000 });
    expect(full.reconciliation).toMatchObject({ status: 'ok', runningBalanceBreaks: [] });
    expect(later.statement).toMatchObject({
      openingBalanceMinor: 130000,
      closingBalanceMinor: 30000,
    });
  });

  it('reports where the running balance breaks', async () => {
    const preview = await previewRows(
      '03.11.2025;Achat TWINT;Kiosque;10.00;;65.00',
      '01.11.2025;Crédit;Alex Muster;;100.00;100.00',
    );

    expect(preview.reconciliation.status).toBe('mismatch');
    expect(preview.reconciliation.runningBalanceBreaks).toMatchObject([
      { bookingDate: '2025-11-03', expectedMinor: 9000, statedMinor: 6500, differenceMinor: 2500 },
    ]);
  });
});

describe('commit a Cler export', () => {
  it('importing the same file again adds nothing, identical rows included', async () => {
    const account = await clerAccount();
    const imported = await importFixture(account, FULL_EXPORT);

    const again = await previewImport(t.ctx, { accountId: account.id, ...fixture(FULL_EXPORT) });

    expect([imported.statementFrom, imported.statementTo]).toEqual(['2025-10-01', '2025-11-20']);
    expect(again.counts).toEqual({ total: 7, new: 0, duplicate: 7, nearDuplicate: 0 });
    expect(again.reconciliation.status).toBe('ok');
    expect((await getAccount(t.ctx, account.id)).balanceMinor).toBe(32000);
  });

  it('an overlapping file adds only the rows not already there', async () => {
    const account = await clerAccount();
    await importFixture(account, FULL_EXPORT);

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      ...fixture(OVERLAPPING_EXPORT),
    });
    await commitImport(t.ctx, { previewId: preview.id });

    expect(preview.counts).toEqual({ total: 7, new: 2, duplicate: 5, nearDuplicate: 0 });
    expect(preview.reconciliation.status).toBe('ok');
    expect(preview.added.map((e) => [e.bookingDate, e.rawDescription])).toEqual([
      ['2025-11-25', 'Vergütung · Muster Immobilien AG Rückzahlung Nebenkosten'],
      ['2025-12-01', 'Achat TWINT · Boulangerie Exemple, Lausanne'],
    ]);
    expect((await getAccount(t.ctx, account.id)).balanceMinor).toBe(30000);
  });
});

describe('Cler text decoding', () => {
  it('reads Windows-1252 characters and CRLF line endings', async () => {
    const account = await clerAccount();
    const { content } = clerFile([`01.11.2025;Ordre;"${'a'.repeat(65)}\nfin \x80 5";1.00;;-1.00`]);

    const preview = await previewImport(t.ctx, {
      accountId: account.id,
      fileName: 'made-up.csv',
      content: Buffer.from(
        Buffer.from(content).toString('latin1').replaceAll('\n', '\r\n'),
        'latin1',
      ),
    });

    expect(preview.entries[0]?.rawDescription).toBe(`Ordre · ${'a'.repeat(65)}fin € 5`);
  });
});

describe('rejected Cler uploads', () => {
  it.each([
    ['has no rows', [], 'it has no rows'],
    ['is cut inside a quoted text', ['01.11.2025;Crédit;"Alex'], 'a quoted field is not closed'],
    [
      'is cut inside a row',
      ['01.11.2025;Crédit;Alex;;1.00'],
      'Row 1: it has 5 fields instead of 6',
    ],
    [
      'has an impossible date',
      ['02.11.2025;Crédit;Alex;;1.00;2.00', '31.02.2025;Crédit;Alex;;1.00;1.00'],
      'Row 2: Date de comptabilisation "31.02.2025" is not a date',
    ],
    [
      'has a damaged amount',
      ['01.11.2025;Crédit;Alex;;1x.00;1.00'],
      'Row 1: Montant crédité "1x.00" is not an amount',
    ],
    [
      'has a signed amount',
      ['01.11.2025;Crédit;Alex;-1.00;;1.00'],
      'Row 1: Montant débité "-1.00" has a sign',
    ],
    ['has no balance', ['01.11.2025;Crédit;Alex;;1.00;'], 'Row 1: Solde "" is not an amount'],
    [
      'has both a debit and a credit',
      ['01.11.2025;Crédit;Alex;1.00;1.00;1.00'],
      'Row 1: exactly one of Montant débité and Montant crédité must be filled',
    ],
  ])('rejects a file that %s', async (_case, rows, message) => {
    await expect(previewRows(...rows)).rejects.toThrow(
      `This file doesn't match the Account's Import format (Cler CSV): ${message}`,
    );
  });

  it('rejects a file in another format', async () => {
    const account = await clerAccount();

    for (const name of ['ubs/ubs-chf-2025-10.csv', FOREIGN_BILL]) {
      await expect(
        previewImport(t.ctx, { accountId: account.id, ...fixture(name) }),
      ).rejects.toThrow(
        'This file doesn\'t match the Account\'s Import format (Cler CSV): the column "Date de comptabilisation" is missing',
      );
    }
  });

  it("rejects a file in another Currency than the Account's", async () => {
    const account = await clerAccount();
    const { fileName, content } = clerFile(['01.11.2025;Crédit;Alex;;1.00;1.00']);
    const euros = Buffer.from(content).toString('latin1').replaceAll('(CHF)', '(EUR)');

    await expect(
      previewImport(t.ctx, {
        accountId: account.id,
        fileName,
        content: Buffer.from(euros, 'latin1'),
      }),
    ).rejects.toThrow('EUR');
  });
});
