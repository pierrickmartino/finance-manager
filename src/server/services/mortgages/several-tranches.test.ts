import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { seedTransactions } from '@test/support/transactions';
import { createAccount, getAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { editClassification } from '../transactions/classification';
import { createManualTransaction } from '../transactions/manual';
import { splitTransaction } from '../transactions/split';
import { linkTransfer, transactionSide } from '../transfers';
import { addTranche, getMortgageSummary, readMortgageOverPeriod } from '.';

/**
 * A loan Account holding several Tranches (ADR-0043): a Swiss bank books every Tranche of a
 * Mortgage in one loan Account. Each Tranche has its own amount borrowed and start date, and its
 * balance is that amount less the Principal repayments naming it.
 */

const t = setupTestDatabase();

async function seedLoanAccount(
  openingBalanceMinor: number,
  openingDate: string,
  { name = 'Mortgage account', kind = 'loan' }: { name?: string; kind?: 'loan' | 'current' } = {},
) {
  const bank = await createBank(t.ctx, {
    name: name === 'Mortgage account' ? 'Cantonal bank' : name,
  });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind,
    currency: 'CHF',
    openingBalanceMinor,
    openingDate,
  });
}

function terms(accountId: string, startDate: string, amountBorrowedMinor: number) {
  return {
    accountId,
    rateType: 'fixed' as const,
    rateBasisPoints: 125,
    startDate,
    maturityDate: '2033-01-01',
    amountBorrowedMinor,
  };
}

describe('A loan Account holding several Tranches', () => {
  it('adds a second Tranche starting after the Account’s imported Transactions, each with its own balance', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const account = await seedLoanAccount(-60_000_000, '2020-01-01');
    const [repaidA2020, drawnB, repaidB, repaidA2023] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2020-06-30', amountMinor: 1_000_000 },
      { bookingDate: '2023-03-01', amountMinor: -20_000_000 },
      { bookingDate: '2023-06-30', amountMinor: 1_000_000 },
      { bookingDate: '2023-06-30', amountMinor: 500_000 },
    ]);

    const a = await addTranche(t.ctx, mortgage.id, terms(account.id, '2020-01-01', 60_000_000));
    const b = await addTranche(t.ctx, mortgage.id, terms(account.id, '2023-03-01', 20_000_000));
    await editClassification(t.ctx, repaidA2020!, { trancheId: a.id });
    await editClassification(t.ctx, repaidB!, { trancheId: b.id });
    await editClassification(t.ctx, repaidA2023!, { trancheId: a.id });

    // The Tranche does not touch the Account: its own opening balance and Transactions stand.
    expect(await getAccount(t.ctx, account.id)).toMatchObject({
      openingBalanceMinor: -60_000_000,
      openingDate: '2020-01-01',
      balanceMinor: -77_500_000,
    });
    expect(drawnB).toBeDefined();
    const before = await getMortgageSummary(t.ctx, mortgage.id, { date: '2022-12-31' });
    expect(before.tranches.map((tranche) => [tranche.id, tranche.balanceMinor])).toEqual([
      [a.id, -59_000_000],
      [b.id, 0],
    ]);
    expect(before.outstandingBalanceMinor).toBe(-59_000_000);
    const after = await getMortgageSummary(t.ctx, mortgage.id, { date: '2023-12-31' });
    expect(after.tranches.map((tranche) => [tranche.id, tranche.balanceMinor])).toEqual([
      [a.id, -58_500_000],
      [b.id, -19_000_000],
    ]);
    expect(after.outstandingBalanceMinor).toBe(-77_500_000);
    expect(after.notInTranche).toEqual([]);
  });

  it('shows what no Tranche accounts for as not in any Tranche', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const account = await seedLoanAccount(-80_000_000, '2020-01-01');
    await addTranche(t.ctx, mortgage.id, terms(account.id, '2020-01-01', 60_000_000));
    await addTranche(t.ctx, mortgage.id, terms(account.id, '2020-01-01', 20_000_000));
    // A repayment naming no Tranche, in an Account holding two: it counts for neither.
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2021-06-30', amountMinor: 700_000 },
    ]);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2021-12-31' });

    expect(summary.tranches.map((tranche) => tranche.balanceMinor)).toEqual([
      -60_000_000, -20_000_000,
    ]);
    expect(summary.outstandingBalanceMinor).toBe(-79_300_000);
    expect(summary.notInTranche).toEqual([
      {
        accountId: account.id,
        accountName: 'Mortgage account',
        bankName: 'Cantonal bank',
        currency: 'CHF',
        balanceMinor: 700_000,
        chfBalanceMinor: 700_000,
      },
    ]);
  });

  it('counts a repayment naming no Tranche for the only Tranche its Account holds', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const account = await seedLoanAccount(-50_000_000, '2024-01-01');
    await addTranche(t.ctx, mortgage.id, terms(account.id, '2024-01-01', 50_000_000));
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2024-03-31', amountMinor: 1_000_000 },
    ]);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-12-31',
    });

    expect(summary.tranches[0]!.balanceMinor).toBe(-49_000_000);
    expect(summary.notInTranche).toEqual([]);
    expect(period.tranches[0]!.principalRepayments.amountMinor).toBe(1_000_000);
  });
});

describe('Naming the Tranche a repayment is for', () => {
  /** A Mortgage of two Tranches in one loan Account, and a current Account paying them. */
  async function household() {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const account = await seedLoanAccount(-80_000_000, '2020-01-01');
    const current = await seedLoanAccount(10_000_000, '2020-01-01', {
      name: 'Current',
      kind: 'current',
    });
    const a = await addTranche(t.ctx, mortgage.id, terms(account.id, '2020-01-01', 60_000_000));
    const b = await addTranche(t.ctx, mortgage.id, terms(account.id, '2020-01-01', 20_000_000));
    return { mortgage, account, current, a, b };
  }

  async function manual(accountId: string, bookingDate: string, amountMinor: number) {
    return createManualTransaction(t.ctx, {
      accountId,
      bookingDate,
      amountMinor,
      description: 'Mortgage payment',
    });
  }

  it('keeps the Tranche a loan Account side names when it is linked as a Transfer', async () => {
    const { mortgage, account, current, b } = await household();
    const credit = await manual(account.id, '2024-03-31', 1_000_000);
    await editClassification(t.ctx, credit.id, { trancheId: b.id });
    const debit = await manual(current.id, '2024-03-31', -1_000_000);

    await linkTransfer(t.ctx, { sides: [transactionSide(debit.id), transactionSide(credit.id)] });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches.map((tranche) => tranche.balanceMinor)).toEqual([
      -60_000_000, -19_000_000,
    ]);
    expect(summary.notInTranche).toEqual([]);
  });

  it('names a Tranche on a Split line of its loan Account', async () => {
    const { mortgage, account, a, b } = await household();
    const credit = await manual(account.id, '2024-03-31', 1_500_000);
    const group = await createCategoryGroup(t.ctx, { name: 'Moves', type: 'capital' });
    const moves = await createCategory(t.ctx, { groupId: group.id, name: 'Repayments' });

    await splitTransaction(t.ctx, credit.id, [
      { amountMinor: 1_000_000, categoryId: moves.id, trancheId: a.id },
      { amountMinor: 500_000, categoryId: moves.id, trancheId: b.id },
    ]);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches.map((tranche) => tranche.balanceMinor)).toEqual([
      -59_000_000, -19_500_000,
    ]);
  });

  it('keeps the name on a loan Account line whatever its Category becomes', async () => {
    const { account, a } = await household();
    const credit = await manual(account.id, '2024-03-31', 1_000_000);
    const group = await createCategoryGroup(t.ctx, { name: 'Moves', type: 'capital' });
    const moves = await createCategory(t.ctx, { groupId: group.id, name: 'Repayments' });
    await editClassification(t.ctx, credit.id, { trancheId: a.id });

    const classified = await editClassification(t.ctx, credit.id, { categoryId: moves.id });

    expect(classified.tranche).toEqual({
      id: a.id,
      name: 'Mortgage account · 01.01.2020',
      accountId: account.id,
    });
  });

  it('refuses a Tranche of another loan Account on a line that is no Mortgage interest', async () => {
    const { mortgage, current } = await household();
    const other = await seedLoanAccount(-1_000_000, '2020-01-01', { name: 'Other loan' });
    const elsewhere = await addTranche(
      t.ctx,
      mortgage.id,
      terms(other.id, '2020-01-01', 1_000_000),
    );
    const credit = await manual(current.id, '2024-03-31', 1_000_000);

    await expect(
      editClassification(t.ctx, credit.id, { trancheId: elsewhere.id }),
    ).rejects.toMatchObject({
      code: 'validation',
      message:
        "Only a Transaction in an Expense Category, or on the Tranche's loan Account, can name a Tranche",
    });
  });
});
