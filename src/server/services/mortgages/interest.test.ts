import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { fixToday, loadSection } from '@test/support/analytics';
import { presetPeriod } from '@/lib/analytics/period';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup, type Category } from '../categories';
import { editClassification } from '../transactions/classification';
import { createManualTransaction } from '../transactions/manual';
import { splitTransaction } from '../transactions/split';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import {
  addTranche,
  getMortgageSummary,
  listMortgageDrill,
  listTrancheChoices,
  readMortgageOverPeriod,
} from '.';

/**
 * Mortgage interest (spec #445, #449): a bank debit, whole or one Split line, under an Expense
 * Category that names the Tranche it pays interest for. Counted by booking date, as an Expense.
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

async function seedAccount(name: string, kind: 'current' | 'loan', currency = 'CHF') {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind,
    currency,
    openingBalanceMinor: kind === 'current' ? 10_000_000 : -50_000_000,
    openingDate: '2023-01-01',
  });
  return account.id;
}

/** A loan Account holding one Tranche, which borrowed what the Account opened at. */
async function seedTranche(mortgageId: string, name: string, currency = 'CHF') {
  const loan = await seedAccount(name, 'loan', currency);
  return addTranche(t.ctx, mortgageId, {
    accountId: loan,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2023-01-01',
    maturityDate: '2034-01-01',
    amountBorrowedMinor: 50_000_000,
  });
}

type Tranche = Awaited<ReturnType<typeof seedTranche>>;

async function category(type: 'income' | 'expense' | 'capital', name: string): Promise<Category> {
  const group = await createCategoryGroup(t.ctx, { name: `${name} group`, type });
  return createCategory(t.ctx, { groupId: group.id, name });
}

async function debit(accountId: string, bookingDate: string, amountMinor: number) {
  const transaction = await createManualTransaction(t.ctx, {
    accountId,
    bookingDate,
    amountMinor,
    description: 'Mortgage payment',
  });
  return transaction.id;
}

/** A household with a Mortgage of two CHF Tranches, a current Account and an interest Category. */
async function household() {
  const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
  const current = await seedAccount('Current', 'current');
  const fixed = await seedTranche(mortgage.id, 'Fixed 10y');
  const saron = await seedTranche(mortgage.id, 'SARON');
  const interest = await category('expense', 'Mortgage interest');
  return { mortgage, current, fixed, saron, interest };
}

/** A whole debit classified as Mortgage interest for `tranche`. */
async function payInterest(
  from: string,
  tranche: Tranche,
  interest: Category,
  bookingDate: string,
  amountMinor: number,
): Promise<string> {
  const id = await debit(from, bookingDate, -amountMinor);
  await editClassification(t.ctx, id, { categoryId: interest.id, trancheId: tranche.id });
  return id;
}

/** A combined debit split into a Mortgage interest line and a Principal repayment line. */
async function payCombined(
  from: string,
  tranche: Tranche,
  interest: Category,
  bookingDate: string,
  { interestMinor, principalMinor }: { interestMinor: number; principalMinor: number },
): Promise<string> {
  const id = await debit(from, bookingDate, -(interestMinor + principalMinor));
  const split = await splitTransaction(t.ctx, id, [
    { amountMinor: -interestMinor, categoryId: interest.id, trancheId: tranche.id },
    { amountMinor: -principalMinor, categoryId: interest.id },
  ]);
  const credit = await debit(tranche.accountId, bookingDate, principalMinor);
  await linkTransfer(t.ctx, {
    sides: [splitLineSide(split.splitLines[1]!.id), transactionSide(credit)],
  });
  return id;
}

describe('Naming a Tranche on a Transaction', () => {
  it("offers the Tranches in the Transaction's Currency, by Mortgage", async () => {
    const { mortgage, fixed, saron } = await household();
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const alpine = await seedTranche(chalet.id, 'Alpine');
    await seedTranche(mortgage.id, 'Euro tranche', 'EUR');

    expect(await listTrancheChoices(t.ctx, { currency: 'CHF' })).toEqual([
      { id: alpine.id, name: 'Alpine', accountId: alpine.accountId, mortgageName: 'Chalet' },
      { id: fixed.id, name: 'Fixed 10y', accountId: fixed.accountId, mortgageName: 'Home' },
      { id: saron.id, name: 'SARON', accountId: saron.accountId, mortgageName: 'Home' },
    ]);
  });

  it('names the Tranche of a whole debit in an Expense Category', async () => {
    const { current, fixed, interest } = await household();
    const id = await debit(current, '2024-03-31', -62_500);

    const classification = await editClassification(t.ctx, id, {
      categoryId: interest.id,
      trancheId: fixed.id,
    });

    expect(classification.category?.id).toBe(interest.id);
    expect(classification.tranche).toEqual({
      id: fixed.id,
      name: 'Fixed 10y',
      accountId: fixed.accountId,
    });
  });

  it('refuses a Tranche outside an Expense Category, or without a Category', async () => {
    const { current, fixed } = await household();
    const salary = await category('income', 'Salary');
    const property = await category('capital', 'Property');
    const id = await debit(current, '2024-03-31', -62_500);

    for (const changes of [
      { categoryId: salary.id, trancheId: fixed.id },
      { categoryId: property.id, trancheId: fixed.id },
      { trancheId: fixed.id },
    ]) {
      await expect(editClassification(t.ctx, id, changes)).rejects.toMatchObject({
        code: 'validation',
        message:
          "Only a Transaction in an Expense Category, or on the Tranche's loan Account, can name a Tranche",
      });
    }
  });

  it('refuses a loan Account, which is no Tranche, and a Tranche in another Currency', async () => {
    const { mortgage, current, interest } = await household();
    const carLoan = await seedAccount('Car loan', 'loan');
    const euros = await seedTranche(mortgage.id, 'Euro tranche', 'EUR');
    const id = await debit(current, '2024-03-31', -62_500);

    await expect(
      editClassification(t.ctx, id, { categoryId: interest.id, trancheId: carLoan }),
    ).rejects.toMatchObject({ code: 'validation', message: 'Choose a Tranche of a Mortgage' });
    await expect(
      editClassification(t.ctx, id, { categoryId: interest.id, trancheId: euros.id }),
    ).rejects.toMatchObject({
      code: 'validation',
      message: "Mortgage interest must be paid in its Tranche's Currency",
    });
  });

  it('drops the Tranche when the Category leaves Expense, and clears it on request', async () => {
    const { current, fixed, interest } = await household();
    const salary = await category('income', 'Salary');
    const first = await payInterest(current, fixed, interest, '2024-03-31', 62_500);
    const second = await payInterest(current, fixed, interest, '2024-03-31', 62_500);

    const moved = await editClassification(t.ctx, first, { categoryId: salary.id });
    const cleared = await editClassification(t.ctx, second, { trancheId: null });

    expect(moved.tranche).toBeNull();
    expect(cleared).toMatchObject({ tranche: null, category: { id: interest.id } });
  });

  it('names the Tranche on a Split line in an Expense Category, and on no other line', async () => {
    const { current, fixed, interest } = await household();
    const property = await category('capital', 'Property');
    const id = await debit(current, '2024-03-31', -1_062_500);

    const split = await splitTransaction(t.ctx, id, [
      { amountMinor: -62_500, categoryId: interest.id, trancheId: fixed.id },
      { amountMinor: -1_000_000, categoryId: property.id },
    ]);

    expect(split.splitLines.map((line) => line.tranche)).toEqual([
      { id: fixed.id, name: 'Fixed 10y', accountId: fixed.accountId },
      null,
    ]);
    await expect(
      splitTransaction(t.ctx, id, [
        { amountMinor: -62_500, categoryId: interest.id },
        { amountMinor: -1_000_000, categoryId: property.id, trancheId: fixed.id },
      ]),
    ).rejects.toMatchObject({
      code: 'validation',
      message:
        "Only a Split line in an Expense Category, or on the Tranche's loan Account, can name a Tranche",
    });
  });

  it('splits a combined debit into a Mortgage interest line and a Principal repayment line', async () => {
    const { mortgage, current, fixed, interest } = await household();

    const id = await payCombined(current, fixed, interest, '2024-03-31', {
      interestMinor: 62_500,
      principalMinor: 1_000_000,
    });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-03-31' });
    expect(summary.tranches[0]!.balanceMinor).toBe(-49_000_000);
    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-06-30',
    });
    expect(period.mortgageInterest).toEqual({ chfAmountMinor: 62_500, transactionIds: [id] });
    expect(period.principalRepayments.chfAmountMinor).toBe(1_000_000);
  });
});

describe('Mortgage interest over a Period', () => {
  it('sums the interest per Tranche and in total, whole and split, by booking date', async () => {
    const { mortgage, current, fixed, saron, interest } = await household();
    await payInterest(current, fixed, interest, '2023-12-31', 9_999);
    const whole = await payInterest(current, fixed, interest, '2024-03-31', 62_500);
    const combined = await payCombined(current, saron, interest, '2024-04-30', {
      interestMinor: 30_000,
      principalMinor: 500_000,
    });
    const refund = await debit(current, '2024-05-15', 2_500);
    await editClassification(t.ctx, refund, { categoryId: interest.id, trancheId: fixed.id });
    // Interest paid for both Tranches in one debit counts once in the Mortgage's Drill-down.
    const both = await debit(current, '2024-06-30', -100_000);
    await splitTransaction(t.ctx, both, [
      { amountMinor: -60_000, categoryId: interest.id, trancheId: fixed.id },
      { amountMinor: -40_000, categoryId: interest.id, trancheId: saron.id },
    ]);

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-06-30',
    });

    expect(period.tranches).toEqual([
      expect.objectContaining({
        id: fixed.id,
        mortgageInterest: {
          amountMinor: 62_500 - 2_500 + 60_000,
          chfAmountMinor: 120_000,
          transactionIds: [both, refund, whole],
        },
      }),
      expect.objectContaining({
        id: saron.id,
        mortgageInterest: {
          amountMinor: 70_000,
          chfAmountMinor: 70_000,
          transactionIds: [both, combined],
        },
      }),
    ]);
    expect(period.mortgageInterest).toEqual({
      chfAmountMinor: 190_000,
      transactionIds: [both, refund, combined, whole],
    });
  });

  it('counts no interest whose line left its Expense Category', async () => {
    const { mortgage, current, fixed, interest } = await household();
    const id = await payInterest(current, fixed, interest, '2024-03-31', 62_500);
    const savings = await seedAccount('Savings', 'current');
    const credit = await debit(savings, '2024-03-31', 62_500);
    await linkTransfer(t.ctx, { sides: [transactionSide(id), transactionSide(credit)] });

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-06-30',
    });

    expect(period.mortgageInterest).toEqual({ chfAmountMinor: 0, transactionIds: [] });
  });

  it("lists the Transactions behind a Tranche's interest, or the Mortgage's", async () => {
    const { mortgage, current, fixed, saron, interest } = await household();
    const whole = await payInterest(current, fixed, interest, '2024-03-31', 62_500);
    const combined = await payCombined(current, saron, interest, '2024-04-30', {
      interestMinor: 30_000,
      principalMinor: 500_000,
    });
    const reading = { preset: 'year-to-date', today: '2024-06-30' } as const;

    const tranche = await listMortgageDrill(t.ctx, mortgage.id, {
      ...reading,
      figure: 'mortgageInterest',
      trancheId: saron.id,
    });
    const total = await listMortgageDrill(t.ctx, mortgage.id, {
      ...reading,
      figure: 'mortgageInterest',
    });

    expect(tranche).toMatchObject({ figure: 'mortgageInterest', chfAmountMinor: 30_000 });
    expect(tranche.transactions.map((transaction) => transaction.id)).toEqual([combined]);
    expect(total.chfAmountMinor).toBe(92_500);
    expect(total.transactions.map((transaction) => transaction.id)).toEqual([combined, whole]);
  });
});

describe('Mortgage interest in Profit and loss', () => {
  it('counts as an Expense on its booking date, the Principal repayment not at all', async () => {
    fixToday('2024-06-30');
    const { current, fixed, saron, interest } = await household();
    await payInterest(current, fixed, interest, '2023-12-31', 9_999);
    await payInterest(current, fixed, interest, '2024-03-31', 62_500);
    await payCombined(current, saron, interest, '2024-04-30', {
      interestMinor: 30_000,
      principalMinor: 500_000,
    });

    const { rows } = await loadSection(t.ctx, presetPeriod('year-to-date'), 'profitAndLoss');

    expect(rows.find((row) => row.id === 'expense')?.value).toBe(92_500);
  });
});
