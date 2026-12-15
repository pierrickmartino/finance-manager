import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup, type Category } from '../categories';
import { editClassification } from '../transactions/classification';
import { createManualTransaction } from '../transactions/manual';
import { linkTransfer, transactionSide } from '../transfers';
import { addTranche, readMortgageOverPeriod, type TrancheInput } from '.';

/**
 * Effective rate (spec #445, #450): over a Period, the Mortgage interest paid divided by the
 * average daily Outstanding balance, annualised by the Period's day count; per Tranche and for the
 * Mortgage, not shown when the average balance is zero.
 *
 * Every case reads year to date on 2024-06-30: 2024-01-01 to 2024-06-30, 182 days.
 */

const t = setupTestDatabase();

const TODAY = '2024-06-30';

async function seedAccount(
  name: string,
  kind: 'current' | 'loan',
  openingBalanceMinor = 100_000_000,
): Promise<string> {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind,
    currency: 'CHF',
    openingBalanceMinor,
    openingDate: '2023-01-01',
  });
  return account.id;
}

/** A loan Account holding one Tranche, which borrowed what the Account opened at. */
async function seedTranche(
  mortgageId: string,
  name: string,
  terms: Pick<TrancheInput, 'rateType' | 'rateBasisPoints'> & { amountBorrowedMinor: number },
) {
  const loan = await seedAccount(name, 'loan', -terms.amountBorrowedMinor);
  return addTranche(t.ctx, mortgageId, {
    accountId: loan,
    startDate: '2023-01-01',
    maturityDate: terms.rateType === 'fixed' ? '2034-01-01' : null,
    ...terms,
  });
}

type Tranche = Awaited<ReturnType<typeof seedTranche>>;

async function manual(accountId: string, bookingDate: string, amountMinor: number) {
  return createManualTransaction(t.ctx, {
    accountId,
    bookingDate,
    amountMinor,
    description: 'Mortgage payment',
  });
}

async function interestCategory(): Promise<Category> {
  const group = await createCategoryGroup(t.ctx, { name: 'Housing', type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name: 'Mortgage interest' });
}

/** A whole debit classified as Mortgage interest for `tranche`. */
async function payInterest(
  from: string,
  tranche: Tranche,
  interest: Category,
  bookingDate: string,
  amountMinor: number,
): Promise<void> {
  const debit = await manual(from, bookingDate, -amountMinor);
  await editClassification(t.ctx, debit.id, { categoryId: interest.id, trancheId: tranche.id });
}

/** A whole debit linked as a Principal repayment Transfer to `tranche`'s loan Account. */
async function repay(
  from: string,
  tranche: Tranche,
  bookingDate: string,
  amountMinor: number,
): Promise<void> {
  const debit = await manual(from, bookingDate, -amountMinor);
  const credit = await manual(tranche.accountId, bookingDate, amountMinor);
  await linkTransfer(t.ctx, { sides: [transactionSide(debit.id), transactionSide(credit.id)] });
}

/** A Mortgage with a fixed and a SARON Tranche, a current Account and data from 2023. */
async function household() {
  const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
  const current = await seedAccount('Current', 'current');
  const fixed = await seedTranche(mortgage.id, 'Fixed 10y', {
    rateType: 'fixed',
    rateBasisPoints: 125,
    amountBorrowedMinor: 50_000_000,
  });
  const saron = await seedTranche(mortgage.id, 'SARON', {
    rateType: 'saron',
    rateBasisPoints: 60,
    amountBorrowedMinor: 30_000_000,
  });
  const interest = await interestCategory();
  // Interest paid before the Period: the data starts in 2023, so the Period is not cut.
  await payInterest(current, fixed, interest, '2023-12-31', 150_000);
  return { mortgage, current, fixed, saron, interest };
}

const read = (mortgageId: string) =>
  readMortgageOverPeriod(t.ctx, mortgageId, { preset: 'year-to-date', today: TODAY });

describe('Effective rate over a Period', () => {
  it('rates a fixed Tranche on its average daily balance, not its balance at either end', async () => {
    const { mortgage, current, fixed, interest } = await household();
    // CHF 500,000 owed for 91 days, CHF 400,000 for the other 91: CHF 450,000 on average.
    await repay(current, fixed, '2024-04-01', 10_000_000);
    await payInterest(current, fixed, interest, '2024-03-31', 156_250);
    await payInterest(current, fixed, interest, '2024-06-30', 124_229);

    const period = await read(mortgage.id);

    expect(period).toMatchObject({ from: '2024-01-01', to: TODAY });
    // 280,479 / 45,000,000 × 365 / 182 = 1.2500%; on the end balance it would read 1.41%.
    expect(period.tranches[0]).toMatchObject({
      id: fixed.id,
      rateType: 'fixed',
      rateBasisPoints: 125,
      effectiveRateBasisPoints: 125,
    });
  });

  it('rates a SARON Tranche on the interest it paid, beside its bank margin', async () => {
    const { mortgage, current, saron, interest } = await household();
    await payInterest(current, saron, interest, '2024-03-31', 45_000);
    await payInterest(current, saron, interest, '2024-06-30', 52_000);

    const period = await read(mortgage.id);

    // 97,000 / 30,000,000 × 365 / 182 = 0.6484%.
    expect(period.tranches[1]).toMatchObject({
      id: saron.id,
      rateType: 'saron',
      rateBasisPoints: 60,
      effectiveRateBasisPoints: 65,
    });
  });

  it('rates the Mortgage on all its interest over its average Outstanding balance', async () => {
    const { mortgage, current, fixed, saron, interest } = await household();
    await repay(current, fixed, '2024-04-01', 10_000_000);
    await payInterest(current, fixed, interest, '2024-03-31', 156_250);
    await payInterest(current, fixed, interest, '2024-06-30', 124_229);
    await payInterest(current, saron, interest, '2024-03-31', 45_000);
    await payInterest(current, saron, interest, '2024-06-30', 52_000);

    const period = await read(mortgage.id);

    // 377,479 / 75,000,000 × 365 / 182 = 1.0094%, not the mean of the Tranches' rates (0.95%).
    expect(period.effectiveRateBasisPoints).toBe(101);
  });

  it('shows no Effective rate when the average balance over the Period is zero', async () => {
    const { mortgage, current, fixed, saron, interest } = await household();
    await repay(current, fixed, '2023-06-30', 50_000_000);
    await repay(current, saron, '2023-06-30', 30_000_000);
    // A last charge booked after the Tranche was repaid: interest with nothing owed.
    await payInterest(current, fixed, interest, '2024-01-15', 20_000);

    const period = await read(mortgage.id);

    expect(period.tranches.map((tranche) => tranche.effectiveRateBasisPoints)).toEqual([
      null,
      null,
    ]);
    expect(period.effectiveRateBasisPoints).toBeNull();
  });

  it('rates each Tranche of one loan Account on its own balance', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current');
    const loan = await seedAccount('Mortgage account', 'loan', -80_000_000);
    const terms = {
      accountId: loan,
      rateType: 'fixed',
      startDate: '2023-01-01',
      maturityDate: '2034-01-01',
    } as const;
    const fixed = await addTranche(t.ctx, mortgage.id, {
      ...terms,
      rateBasisPoints: 125,
      amountBorrowedMinor: 50_000_000,
    });
    const other = await addTranche(t.ctx, mortgage.id, {
      ...terms,
      rateBasisPoints: 200,
      amountBorrowedMinor: 30_000_000,
    });
    const interest = await interestCategory();
    await payInterest(current, fixed, interest, '2023-12-31', 1);
    // 0.0125 × 50,000,000 × 182 / 365 and 0.02 × 30,000,000 × 182 / 365.
    await payInterest(current, fixed, interest, '2024-06-30', 311_644);
    await payInterest(current, other, interest, '2024-06-30', 299_178);

    const period = await read(mortgage.id);

    expect(period.tranches.map((tranche) => tranche.effectiveRateBasisPoints)).toEqual([125, 200]);
  });

  it('rates the Mortgage on its loan Accounts’ balance, a repayment naming no Tranche included', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current');
    const loan = await seedAccount('Mortgage account', 'loan', -80_000_000);
    const terms = {
      accountId: loan,
      rateType: 'fixed',
      rateBasisPoints: 125,
      startDate: '2023-01-01',
      maturityDate: '2034-01-01',
    } as const;
    const fixed = await addTranche(t.ctx, mortgage.id, {
      ...terms,
      amountBorrowedMinor: 50_000_000,
    });
    const other = await addTranche(t.ctx, mortgage.id, {
      ...terms,
      amountBorrowedMinor: 30_000_000,
    });
    // In an Account holding two open Tranches, a repayment naming none counts for neither: the
    // Account owes 40,000,000 over the whole Period, its Tranches 80,000,000.
    await manual(loan, '2023-12-31', 40_000_000);
    const interest = await interestCategory();
    await payInterest(current, fixed, interest, '2024-06-30', 400_000);
    await payInterest(current, other, interest, '2024-06-30', 400_000);

    const period = await read(mortgage.id);

    // 800,000 / 40,000,000 × 365 / 182 = 4.011%, not 2.006% on the Tranches' 80,000,000.
    expect(period.effectiveRateBasisPoints).toBe(401);
  });

  it('shows no Effective rate for a Mortgage without Tranches', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Empty' });

    const period = await read(mortgage.id);

    expect(period.effectiveRateBasisPoints).toBeNull();
  });
});
