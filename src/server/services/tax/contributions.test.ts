import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { NO_HOLDER_ID } from '@/lib/tax/links';
import { archiveAccount, createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { createHolder } from '../pension';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { readTaxDrill, readTaxFile } from '.';

/** The Tax file's 3a contributions (GLOSSARY, spec #541). Amounts are CHF minor units. */

const t = setupTestDatabase();

const read = async (year = 2025) =>
  (await readTaxFile(t.ctx, { year, today: '2026-03-20' })).contributions;

interface Seed3a {
  holderId?: string;
  currency?: string;
  openingDate?: string;
}

/** A 3a Account at its own Bank. */
async function seed3a(name: string, { currency = 'CHF', ...options }: Seed3a = {}) {
  const bank = await createBank(t.ctx, { name: `Bank ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency,
    kind: '3a',
    openingBalanceMinor: 0,
    ...options,
  });
}

/** Books one Transaction and returns its id. */
async function book(account: Account, bookingDate: string, amountMinor: number): Promise<string> {
  const [id] = await seedClassified(t.ctx, account, [{ bookingDate, amountMinor }]);
  return id!;
}

interface Payment {
  from: Account;
  to: Account;
  amountMinor: number;
  date: string;
  /** The day it is booked where it arrives, when another. */
  arrives?: string;
}

/** Money moved from one Account to another, its two sides linked as a Transfer. */
async function transfer({ from, to, amountMinor, date, arrives = date }: Payment): Promise<void> {
  const out = await book(from, date, -amountMinor);
  const into = await book(to, arrives, amountMinor);
  await linkTransfer(t.ctx, { sides: [transactionSide(out), transactionSide(into)] });
}

/** Two Expense Categories, for the lines of a Split. */
async function twoCategories(): Promise<[string, string]> {
  const group = await createCategoryGroup(t.ctx, { name: 'Bank costs', type: 'expense' });
  const first = await createCategory(t.ctx, { groupId: group.id, name: 'Fees' });
  const second = await createCategory(t.ctx, { groupId: group.id, name: 'Other' });
  return [first.id, second.id];
}

describe('3a contributions', () => {
  it('totals the Transfers into each 3a Account, per Holder and per Account', async () => {
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    const ben = await createHolder(t.ctx, { name: 'Ben' });
    const main = await seedAccount(t.ctx, 'Main');
    const viac = await seed3a('Viac', { holderId: anna.id });
    const frankly = await seed3a('Frankly', { holderId: anna.id });
    const finpension = await seed3a('Finpension', { holderId: ben.id });
    await transfer({ from: main, to: viac, amountMinor: 3_000_00, date: '2025-02-01' });
    await transfer({ from: main, to: viac, amountMinor: 1_000_50, date: '2025-08-01' });
    await transfer({ from: main, to: frankly, amountMinor: 2_000_00, date: '2025-03-01' });
    await transfer({ from: main, to: finpension, amountMinor: 7_000_00, date: '2025-04-01' });

    // Viac 3'000.00 + 1'000.50; Anna 4'000.50 + 2'000.00
    expect(await read()).toMatchObject({
      byHolder: [
        {
          holder: { id: anna.id, name: 'Anna' },
          chfMinor: 6_000_50,
          accounts: [
            { id: frankly.id, name: 'Frankly', bankName: 'Bank Frankly', chfMinor: 2_000_00 },
            { id: viac.id, name: 'Viac', bankName: 'Bank Viac', chfMinor: 4_000_50 },
          ],
        },
        { holder: { name: 'Ben' }, chfMinor: 7_000_00, accounts: [{ name: 'Finpension' }] },
      ],
      notCounted: [],
    });
  });

  it('never counts nor lists a move between 3a Accounts', async () => {
    const viac = await seed3a('Viac');
    const frankly = await seed3a('Frankly');
    await transfer({ from: viac, to: frankly, amountMinor: 9_000_00, date: '2025-05-01' });

    const { byHolder, notCounted } = await read();
    expect(byHolder).toMatchObject([{ chfMinor: 0 }]);
    expect(notCounted).toEqual([]);
  });

  it('counts a Transfer crossing New Year in the year it is booked in the 3a Account', async () => {
    const main = await seedAccount(t.ctx, 'Main');
    const viac = await seed3a('Viac', { openingDate: '2024-01-01' });
    await transfer({
      from: main,
      to: viac,
      amountMinor: 500_00,
      date: '2024-12-31',
      arrives: '2025-01-01',
    });
    await transfer({
      from: main,
      to: viac,
      amountMinor: 70_00,
      date: '2025-12-31',
      arrives: '2026-01-01',
    });

    expect((await read(2024)).byHolder).toMatchObject([{ chfMinor: 0 }]);
    expect((await read(2025)).byHolder).toMatchObject([{ chfMinor: 500_00 }]);
    expect((await read(2026)).byHolder).toMatchObject([{ chfMinor: 70_00 }]);
  });

  it('counts a Split line for its own amount, on either side of the Transfer', async () => {
    const [fees, other] = await twoCategories();
    const main = await seedAccount(t.ctx, 'Main');
    const viac = await seed3a('Viac');
    // 1'000 into the 3a: 900 from Main, itself a line of a payment of 950, and 100 of something else
    const out = await splitTransaction(t.ctx, await book(main, '2025-06-01', -950_00), [
      { amountMinor: -900_00, categoryId: fees },
      { amountMinor: -50_00, categoryId: other },
    ]);
    const received = await book(viac, '2025-06-02', 1_000_00);
    const into = await splitTransaction(t.ctx, received, [
      { amountMinor: 900_00, categoryId: fees },
      { amountMinor: 100_00, categoryId: other },
    ]);
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(out.splitLines[0]!.id), splitLineSide(into.splitLines[0]!.id)],
    });

    const { byHolder, notCounted } = await read();
    expect(byHolder).toMatchObject([{ chfMinor: 900_00 }]);
    expect(notCounted).toMatchObject([
      { transaction: { id: received }, lineId: into.splitLines[1]!.id, amountMinor: 100_00 },
    ]);
  });

  it('lists interest and a Transfer not linked as not counted, and money out nowhere', async () => {
    const viac = await seed3a('Viac');
    const main = await seedAccount(t.ctx, 'Main');
    await book(main, '2025-03-01', -600_00);
    const unlinked = await book(viac, '2025-03-01', 600_00);
    await book(viac, '2025-04-01', -8_00);
    const interest = await book(viac, '2025-12-31', 12_34);

    const { byHolder, notCounted } = await read();
    expect(byHolder).toMatchObject([{ chfMinor: 0 }]);
    expect(notCounted).toMatchObject([
      { transaction: { id: unlinked, accountName: 'Viac' }, lineId: null, amountMinor: 600_00 },
      { transaction: { id: interest }, lineId: null, amountMinor: 12_34 },
    ]);
  });

  it('puts the 3a Accounts with no Holder last, under none', async () => {
    const zoe = await createHolder(t.ctx, { name: 'Zoe' });
    await createHolder(t.ctx, { name: 'Without a 3a' });
    const main = await seedAccount(t.ctx, 'Main');
    await seed3a('Viac', { holderId: zoe.id });
    const orphan = await seed3a('Orphan');
    await transfer({ from: main, to: orphan, amountMinor: 40_00, date: '2025-05-01' });

    expect((await read()).byHolder).toMatchObject([
      { holder: { name: 'Zoe' }, chfMinor: 0, accounts: [{ name: 'Viac', chfMinor: 0 }] },
      { holder: null, chfMinor: 40_00, accounts: [{ name: 'Orphan', chfMinor: 40_00 }] },
    ]);
  });

  it('leaves out a 3a Account opened later or archived, unless it had a contribution', async () => {
    const main = await seedAccount(t.ctx, 'Main');
    await seed3a('Opened later', { openingDate: '2026-01-01' });
    await archiveAccount(t.ctx, (await seed3a('Archived')).id);
    const emptied = await seed3a('Emptied');
    await transfer({ from: main, to: emptied, amountMinor: 40_00, date: '2025-05-01' });
    await archiveAccount(t.ctx, emptied.id);

    expect((await read()).byHolder).toMatchObject([{ accounts: [{ name: 'Emptied' }] }]);
    expect((await read()).byHolder[0]!.accounts).toHaveLength(1);
  });

  it('leaves out a 3a Account with no opening date whose first sign comes after the year', async () => {
    await book(await seed3a('Started later'), '2026-01-01', 10_00);
    await seed3a('No sign');

    expect((await read()).byHolder).toMatchObject([{ accounts: [{ name: 'No sign' }] }]);
    expect((await read()).byHolder[0]!.accounts).toHaveLength(1);
  });

  it('converts a foreign contribution at the FX rate of its date and names its Currency', async () => {
    await seedEurRates(t.ctx, [['2025-05-01', '0.9400']]);
    const main = await seedAccount(t.ctx, 'Main', 'EUR');
    const viac = await seed3a('Viac', { currency: 'EUR' });
    await transfer({ from: main, to: viac, amountMinor: 100_00, date: '2025-05-01' });
    // Before the first rate
    await transfer({ from: main, to: viac, amountMinor: 5_00, date: '2025-02-01' });

    const file = await readTaxFile(t.ctx, { year: 2025, today: '2026-03-20' });
    expect(file.contributions.byHolder).toMatchObject([
      { chfMinor: 94_00, unconvertedCount: 1, accounts: [{ chfMinor: 94_00 }] },
    ]);
    expect(file.rates.currencies).toMatchObject([{ currency: 'EUR' }]);
  });

  it("opens a Holder's total, or one 3a Account's, on its Transactions", async () => {
    const anna = await createHolder(t.ctx, { name: 'Anna' });
    const main = await seedAccount(t.ctx, 'Main');
    const viac = await seed3a('Viac', { holderId: anna.id });
    const frankly = await seed3a('Frankly', { holderId: anna.id });
    const orphan = await seed3a('Orphan');
    await transfer({ from: main, to: viac, amountMinor: 3_000_00, date: '2025-02-01' });
    await transfer({ from: main, to: frankly, amountMinor: 2_000_00, date: '2025-03-01' });
    await transfer({ from: main, to: orphan, amountMinor: 40_00, date: '2025-05-01' });
    // Interest is not counted
    await book(viac, '2025-12-31', 12_34);
    const open = (id: string, accountId?: string) =>
      readTaxDrill(t.ctx, {
        year: 2025,
        today: '2026-03-20',
        section: 'contribution',
        id,
        accountId,
      });

    expect(await open(anna.id)).toMatchObject({
      name: '3a contributions, Anna',
      chfMinor: 5_000_00,
      amounts: [
        { transaction: { accountName: 'Frankly' }, chfMinor: 2_000_00 },
        { transaction: { accountName: 'Viac' }, chfMinor: 3_000_00 },
      ],
    });
    const oneAccount = await open(anna.id, viac.id);
    expect(oneAccount).toMatchObject({ accountName: 'Viac', chfMinor: 3_000_00 });
    expect(oneAccount.amounts).toHaveLength(1);
    expect(await open(NO_HOLDER_ID)).toMatchObject({
      name: '3a contributions, No Holder',
      chfMinor: 40_00,
      amounts: [{ transaction: { accountName: 'Orphan' } }],
    });
    await expect(open('not-an-id')).rejects.toMatchObject({ code: 'not_found' });
  });
});
