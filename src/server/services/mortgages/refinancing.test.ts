import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createAccount } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { createManualTransaction } from '../transactions/manual';
import { splitTransaction } from '../transactions/split';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import {
  addTranche,
  createMortgage,
  getMortgageSummary,
  readMortgageOverPeriod,
  type TrancheInput,
} from '.';

/**
 * A Refinancing (spec #445, GLOSSARY: Refinancing): at a Maturity date, a new Tranche of the same
 * Mortgage repays the old one in full by a Transfer; the old one closes at zero and stays listed.
 */

const t = setupTestDatabase();

const BORROWED = 50_000_000;

async function seedLoan(name: string, bankId: string): Promise<string> {
  const account = await createAccount(t.ctx, {
    bankId,
    name,
    kind: 'loan',
    currency: 'CHF',
    openingBalanceMinor: 0,
    openingDate: '2019-01-01',
  });
  return account.id;
}

async function seedTranche(
  mortgageId: string,
  name: string,
  bankId: string,
  terms: Partial<TrancheInput>,
): Promise<string> {
  const loan = await seedLoan(name, bankId);
  await addTranche(t.ctx, mortgageId, {
    accountId: loan,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2019-06-30',
    maturityDate: '2024-06-30',
    openingBalanceMinor: -BORROWED,
    ...terms,
  });
  return loan;
}

/** A Transfer of `amountMinor` from one Account to another on `bookingDate`. */
async function transfer(from: string, to: string, bookingDate: string, amountMinor: number) {
  const description = 'Refinancing';
  const out = await createManualTransaction(t.ctx, {
    accountId: from,
    bookingDate,
    amountMinor: -amountMinor,
    description,
  });
  const into = await createManualTransaction(t.ctx, {
    accountId: to,
    bookingDate,
    amountMinor,
    description,
  });
  await linkTransfer(t.ctx, { sides: [transactionSide(out.id), transactionSide(into.id)] });
}

async function netWorthOn(date: string): Promise<number> {
  const balances = await listAccountBalances(t.ctx, { date });
  return balances.reduce((sum, balance) => sum + (balance.chf?.amountMinor ?? 0), 0);
}

/** A Mortgage whose old Tranche is refinanced on its Maturity date by a new one at `newBank`. */
async function refinance(newBank: string) {
  const mortgage = await createMortgage(t.ctx, { name: 'Home' });
  const oldBank = await createBank(t.ctx, { name: 'Cantonal Bank' });
  const renewedBank =
    newBank === oldBank.name ? oldBank : await createBank(t.ctx, { name: newBank });
  const old = await seedTranche(mortgage.id, 'Fixed 5y', oldBank.id, {});
  const renewed = await seedTranche(mortgage.id, 'Fixed 10y', renewedBank.id, {
    rateBasisPoints: 180,
    startDate: '2024-06-30',
    maturityDate: '2034-06-30',
    // The new Tranche borrows by its Refinancing Transfer, so it opens at zero.
    openingBalanceMinor: 0,
  });
  await transfer(renewed, old, '2024-06-30', BORROWED);
  return { mortgage, old, renewed };
}

describe.each([
  ['at the same Bank', 'Cantonal Bank'],
  ['at a different Bank', 'Online Bank'],
])('A Refinancing %s', (_, newBank) => {
  it('repays the old Tranche to zero by a Transfer from the new one', async () => {
    const { mortgage, old, renewed } = await refinance(newBank);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });

    expect(
      summary.tranches.map(({ accountId, bankName, balanceMinor }) => ({
        accountId,
        bankName,
        balanceMinor,
      })),
    ).toEqual([
      { accountId: old, bankName: 'Cantonal Bank', balanceMinor: 0 },
      { accountId: renewed, bankName: newBank, balanceMinor: -BORROWED },
    ]);
  });

  it('shows the old Tranche as closed, still listed with its past rate', async () => {
    const { mortgage, old, renewed } = await refinance(newBank);
    const statusOn = async (date: string) =>
      (await getMortgageSummary(t.ctx, mortgage.id, { date })).tranches.map(
        ({ accountId, rateBasisPoints, isClosed }) => ({ accountId, rateBasisPoints, isClosed }),
      );

    // Before the Refinancing, the old Tranche still owes and the new one has not borrowed yet.
    expect(await statusOn('2024-06-29')).toEqual([
      { accountId: old, rateBasisPoints: 125, isClosed: false },
      { accountId: renewed, rateBasisPoints: 180, isClosed: false },
    ]);
    expect(await statusOn('2025-01-31')).toEqual([
      { accountId: old, rateBasisPoints: 125, isClosed: true },
      { accountId: renewed, rateBasisPoints: 180, isClosed: false },
    ]);
  });

  it('leaves the Outstanding balance and Net worth unchanged', async () => {
    const { mortgage } = await refinance(newBank);
    const outstandingOn = async (date: string) =>
      (await getMortgageSummary(t.ctx, mortgage.id, { date })).outstandingBalanceMinor;

    expect(await outstandingOn('2024-06-29')).toBe(-BORROWED);
    expect(await outstandingOn('2024-06-30')).toBe(-BORROWED);
    expect(await netWorthOn('2024-06-30')).toBe(await netWorthOn('2024-06-29'));
  });

  it('is no Principal repayment: it reduces no debt', async () => {
    const { mortgage } = await refinance(newBank);

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-12-31',
    });

    expect(period.tranches.map((tranche) => tranche.principalRepayments)).toEqual([
      { amountMinor: 0, chfAmountMinor: 0, transactionIds: [] },
      { amountMinor: 0, chfAmountMinor: 0, transactionIds: [] },
    ]);
    expect(period.principalRepayments).toEqual({ chfAmountMinor: 0, transactionIds: [] });
  });
});

describe('A Refinancing whose Transfer is a Split line of the new Tranche', () => {
  it('is no Principal repayment either', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const bank = await createBank(t.ctx, { name: 'Cantonal Bank' });
    const old = await seedTranche(mortgage.id, 'Fixed 5y', bank.id, {});
    const renewed = await seedTranche(mortgage.id, 'Fixed 10y', bank.id, {
      startDate: '2024-06-30',
      maturityDate: '2034-06-30',
      openingBalanceMinor: 0,
    });
    const fee = 50_000;
    const borrowed = await createManualTransaction(t.ctx, {
      accountId: renewed,
      bookingDate: '2024-06-30',
      amountMinor: -(BORROWED + fee),
      description: 'Refinancing',
    });
    const group = await createCategoryGroup(t.ctx, { name: 'Housing', type: 'expense' });
    const category = await createCategory(t.ctx, { groupId: group.id, name: 'Bank fees' });
    const split = await splitTransaction(t.ctx, borrowed.id, [
      { amountMinor: -BORROWED, categoryId: category.id },
      { amountMinor: -fee, categoryId: category.id },
    ]);
    const repaid = await createManualTransaction(t.ctx, {
      accountId: old,
      bookingDate: '2024-06-30',
      amountMinor: BORROWED,
      description: 'Refinancing',
    });
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(repaid.id)],
    });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-12-31',
    });

    expect(summary.tranches.map((tranche) => tranche.isClosed)).toEqual([true, false]);
    expect(period.principalRepayments).toEqual({ chfAmountMinor: 0, transactionIds: [] });
  });
});
