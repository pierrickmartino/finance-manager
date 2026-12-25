import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { parseCsv } from '@test/support/csv';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createSecuredMortgage } from '@test/support/mortgages';
import { openTestAccount } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';
import { addTranche } from '../mortgages';
import { createHolder } from '../pension';
import { editClassification, splitTransaction } from '../transactions';
import { linkTransfer, transactionSide } from '../transfers';
import { createTaxGroup, exportTaxCsv, markCategory, readTaxFile, setTaxFxRates } from '.';

/** The Tax file as a CSV (spec #541), read back as text. Seeded amounts are minor units. */

const t = setupTestDatabase();
const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);
const HEADER = [
  'Section',
  'Tax group',
  'Mortgage',
  'Holder',
  'Category',
  'Account',
  'Booking date',
  'Description',
  'Amount',
  'Currency',
  'Rate to CHF',
  'CHF value',
];

const exportCsv = (year = 2025) => exportTaxCsv(t.ctx, { year, today: '2026-03-20', fmt });

/** The file's amounts, one record per row by column name, and the lines under them. */
async function read(year?: number) {
  const [header, ...lines] = parseCsv((await exportCsv(year)).text.slice(1));
  expect(header).toEqual(HEADER);
  const blank = lines.findIndex((line) => line.join('') === '');
  const rows = lines
    .slice(0, blank)
    .map((line) => Object.fromEntries(HEADER.map((name, index) => [name, line[index]])));
  return { rows, below: lines.slice(blank + 1) };
}

/** An Expense Category, marked with a new Tax group unless `taxGroup` is null. */
async function seedCategory(name: string, taxGroup: string | null): Promise<string> {
  const group = await createCategoryGroup(t.ctx, { name: `Costs ${name}`, type: 'expense' });
  const category = await createCategory(t.ctx, { groupId: group.id, name });
  if (taxGroup !== null) {
    const { id } = await createTaxGroup(t.ctx, { name: taxGroup });
    await markCategory(t.ctx, category.id, { taxGroupId: id });
  }
  return category.id;
}

/** A Mortgage with one Tranche; returns the Tranche's id. */
async function seedTranche(mortgageName: string): Promise<string> {
  const mortgage = await createSecuredMortgage(t.ctx, { name: mortgageName });
  const loan = await openTestAccount(t.ctx, `Loan ${mortgageName}`, {
    kind: 'loan',
    openingBalanceMinor: -500_000_00,
    openingDate: '2023-01-01',
  });
  const tranche = await addTranche(t.ctx, mortgage.id, {
    accountId: loan.id,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2023-01-01',
    maturityDate: '2034-01-01',
    amountBorrowedMinor: 500_000_00,
  });
  return tranche.id;
}

/** Pays into a new 3a Account from `from`, as a linked Transfer. */
async function contribute(
  from: Account,
  name: string,
  { holderId, amountMinor }: { holderId?: string; amountMinor: number },
): Promise<void> {
  const into = await openTestAccount(t.ctx, name, { kind: '3a', holderId });
  const [paid] = await seedClassified(t.ctx, from, [
    { bookingDate: '2025-11-28', amountMinor: -amountMinor },
  ]);
  const [received] = await seedClassified(t.ctx, into, [
    { bookingDate: '2025-12-01', amountMinor },
  ]);
  await linkTransfer(t.ctx, { sides: [transactionSide(paid!), transactionSide(received!)] });
}

describe('The Tax file as a CSV', () => {
  it('holds a row per Transaction or Split line under a Tax group, oldest first', async () => {
    const doctor = await seedCategory('Doctor', 'Health');
    const gifts = await seedCategory('Gifts', 'Donations');
    const food = await seedCategory('Food', null);
    const main = await seedAccount(t.ctx, 'Main');
    const euro = await seedAccount(t.ctx, 'Euro', 'EUR');
    await setTaxFxRates(t.ctx, { year: 2025, currency: 'EUR', average: '0.9371' });
    const [, mixed] = await seedClassified(t.ctx, main, [
      { bookingDate: '2025-02-01', amountMinor: -300_05, classify: { categoryId: doctor } },
      { bookingDate: '2025-03-01', amountMinor: -100_00, classify: { categoryId: food } },
      { bookingDate: '2025-05-01', amountMinor: -20_00, classify: { categoryId: gifts } },
      { bookingDate: '2024-12-31', amountMinor: -1_00, classify: { categoryId: doctor } },
    ]);
    await splitTransaction(t.ctx, mixed!, [
      { amountMinor: -60_00, categoryId: doctor },
      { amountMinor: -40_00, categoryId: food },
    ]);
    await seedClassified(t.ctx, euro, [
      { bookingDate: '2025-04-01', amountMinor: 50_00, classify: { categoryId: doctor } },
    ]);

    const { rows } = await read();

    expect(rows).toMatchObject([
      { 'Tax group': 'Donations', Category: 'Gifts', 'CHF value': '-20.00' },
      {
        Section: 'Tax groups',
        'Tax group': 'Health',
        Mortgage: '',
        Holder: '',
        Category: 'Doctor',
        Account: 'Main',
        'Booking date': '2025-02-01',
        Amount: '-300.05',
        Currency: 'CHF',
        'Rate to CHF': '1',
        'CHF value': '-300.05',
      },
      { 'Tax group': 'Health', Category: 'Doctor', Amount: '-60.00', 'CHF value': '-60.00' },
      {
        'Tax group': 'Health',
        Account: 'Euro',
        Amount: '50.00',
        Currency: 'EUR',
        'Rate to CHF': '0.9371',
        // 50 x 0.9371 = 46.855
        'CHF value': '46.86',
      },
    ]);
  });

  it('leaves the rate and the CHF value empty without any rate', async () => {
    const doctor = await seedCategory('Doctor', 'Health');
    await seedEurRates(t.ctx, [['2025-04-01', '0.9000']]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Euro', 'EUR'), [
      { bookingDate: '2025-01-02', amountMinor: -9_00, classify: { categoryId: doctor } },
    ]);

    expect((await read()).rows).toMatchObject([
      { Amount: '-9.00', Currency: 'EUR', 'Rate to CHF': '', 'CHF value': '' },
    ]);
  });

  it('names the Mortgage of its interest, in no Tax group, and the Holder of a 3a contribution', async () => {
    const costs = await seedCategory('Bank costs', 'Debts');
    const [home, chalet] = [await seedTranche('Home'), await seedTranche('Chalet')];
    const main = await seedAccount(t.ctx, 'Main');
    await seedClassified(t.ctx, main, [
      {
        bookingDate: '2025-03-31',
        amountMinor: -600_00,
        classify: { categoryId: costs, trancheId: home },
      },
      {
        bookingDate: '2025-06-30',
        amountMinor: -300_00,
        classify: { categoryId: costs, trancheId: chalet },
      },
    ]);
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    await contribute(main, 'Nobody 3a', { amountMinor: 500_00 });
    await contribute(main, 'Anna 3a', { holderId: anna.id, amountMinor: 7_000_00 });

    const interest = { Section: 'Mortgage interest', 'Tax group': '', Category: 'Bank costs' };
    const contribution = { Section: '3a contributions', 'Tax group': '', Category: '' };
    expect((await read()).rows).toMatchObject([
      { ...interest, Mortgage: 'Chalet', Holder: '', Account: 'Main', 'CHF value': '-300.00' },
      { ...interest, Mortgage: 'Home', Holder: '', Account: 'Main', 'CHF value': '-600.00' },
      {
        ...contribution,
        Mortgage: '',
        Holder: 'Anna',
        Account: 'Anna 3a',
        'Booking date': '2025-12-01',
        'CHF value': '7000.00',
      },
      { ...contribution, Holder: 'No Holder', Account: 'Nobody 3a', 'CHF value': '500.00' },
    ]);
  });

  it('adds up to every total of the Tax file, centimes included', async () => {
    const doctor = await seedCategory('Doctor', 'Health');
    const tranche = await seedTranche('Home');
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    const euro = await seedAccount(t.ctx, 'Euro', 'EUR');
    await setTaxFxRates(t.ctx, { year: 2025, currency: 'EUR', average: '0.9371' });
    const interest = { categoryId: doctor, trancheId: tranche };
    await seedClassified(t.ctx, euro, [
      { bookingDate: '2025-02-01', amountMinor: -33_33, classify: { categoryId: doctor } },
      { bookingDate: '2025-02-02', amountMinor: -33_33, classify: { categoryId: doctor } },
      { bookingDate: '2025-02-03', amountMinor: 11_11, classify: { categoryId: doctor } },
    ]);
    const main = await seedAccount(t.ctx, 'Main');
    await seedClassified(t.ctx, main, [
      { bookingDate: '2025-02-04', amountMinor: -77_77, classify: interest },
      { bookingDate: '2025-02-05', amountMinor: -77_77, classify: interest },
    ]);
    await contribute(main, 'First 3a', { holderId: anna.id, amountMinor: 100_05 });
    await contribute(main, 'Second 3a', { holderId: anna.id, amountMinor: 200_10 });

    const { rows } = await read();
    const file = await readTaxFile(t.ctx, { year: 2025, today: '2026-03-20' });
    const sumOf = (column: string, name: string) =>
      rows
        .filter((row) => row[column] === name)
        .reduce((sum, row) => sum + Math.round(Number(row['CHF value']) * 100), 0);

    // 33.33 x 0.9371 = 31.23 twice, less 11.11 x 0.9371 = 10.41
    expect(sumOf('Tax group', 'Health')).toBe(-52_05);
    expect(file.taxGroups).toMatchObject([{ name: 'Health', chfMinor: -52_05 }]);
    expect(sumOf('Mortgage', 'Home')).toBe(-155_54);
    expect(file.mortgageInterest).toMatchObject([{ name: 'Home', chfMinor: -155_54 }]);
    expect(sumOf('Holder', 'Anna')).toBe(300_15);
    expect(file.contributions.byHolder).toMatchObject([{ chfMinor: 300_15 }]);
  });

  it('writes text a spreadsheet would run as a formula as plain text', async () => {
    const doctor = await seedCategory('=Doctor', '+Health');
    const main = await seedAccount(t.ctx, '@Main');
    const [id] = await seedTransactions(t.ctx.db, main, [
      { bookingDate: '2025-02-01', amountMinor: -5_00, rawDescription: '=1+1; "Visit"' },
    ]);
    await editClassification(t.ctx, id!, { categoryId: doctor });

    expect((await read()).rows).toMatchObject([
      {
        'Tax group': "'+Health",
        Category: "'=Doctor",
        Account: "'@Main",
        Description: '\'=1+1; "Visit"',
        Amount: '-5.00',
      },
    ]);
  });

  it('lists what is incomplete under the amounts, a blank line apart', async () => {
    const doctor = await seedCategory('Doctor', 'Health');
    // One Import, up to 1 June
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-02-01', amountMinor: -5_00, classify: { categoryId: doctor } },
      { bookingDate: '2025-06-01', amountMinor: -7_00 },
    ]);

    const { rows, below } = await read();

    expect(rows).toHaveLength(1);
    expect(below).toEqual([
      ['What is incomplete'],
      [expect.stringMatching(/^Main is not complete: its data ends .*2025, before the end/)],
      ['1 Transaction is Unclassified.'],
    ]);
  });

  it('says so when nothing is incomplete, with no amount either', async () => {
    expect(await read()).toEqual({
      rows: [],
      below: [['What is incomplete'], ['Nothing is incomplete in this Tax year.']],
    });
  });

  it('starts with a UTF-8 BOM and is named after its Tax year, "to date" for the current one', async () => {
    const { fileName, text } = await exportCsv(2025);

    expect(fileName).toBe('tax-file-2025.csv');
    expect(text.startsWith('\uFEFFSection;Tax group;')).toBe(true);
    expect((await exportCsv(2026)).fileName).toBe('tax-file-2026-to-date.csv');
  });
});
