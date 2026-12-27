import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup, type Category } from '../categories';
import { editClassification } from '../transactions/classification';
import { createManualTransaction } from '../transactions/manual';
import { addTranche, listMortgagesOverview, readRateStress, type TrancheTermsInput } from '.';

/** What the Rate stress test (GLOSSARY) starts from: today's debt and the last 12 months. */

const t = setupTestDatabase();

const TODAY = '2026-06-30';
const OPENING_DATE = '2023-01-01';

async function seedAccount(
  name: string,
  { kind = 'loan', opening = 0, currency = 'CHF', openingDate = OPENING_DATE } = {},
): Promise<string> {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind: kind as 'loan' | 'current',
    currency,
    openingBalanceMinor: opening,
    openingDate,
  });
  return account.id;
}

/** A loan Account owing `owedMinor` since `startDate`, held by one Tranche. */
async function seedTranche(
  mortgageId: string,
  name: string,
  owedMinor: number,
  {
    startDate = OPENING_DATE,
    currency = 'CHF',
    ...terms
  }: Partial<TrancheTermsInput> & { currency?: string } = {},
) {
  const accountId = await seedAccount(name, {
    opening: -owedMinor,
    openingDate: startDate as string,
    currency,
  });
  return addTranche(t.ctx, mortgageId, {
    accountId,
    rateType: 'fixed',
    rateBasisPoints: 125,
    maturityDate: '2034-01-01',
    amountBorrowedMinor: owedMinor,
    startDate,
    ...terms,
  });
}

async function category(type: 'income' | 'expense', name: string): Promise<Category> {
  const group = await createCategoryGroup(t.ctx, { name: `${name} group`, type });
  return createCategory(t.ctx, { groupId: group.id, name });
}

/** A current Account with a salary since 2023, and the Categories the tests book under. */
async function household() {
  const current = await seedAccount('Current', { kind: 'current' });
  const [salary, food, interest] = await Promise.all([
    category('income', 'Salary'),
    category('expense', 'Food'),
    category('expense', 'Mortgage interest'),
  ]);
  const book = async (
    bookingDate: string,
    amountMinor: number,
    classification?: { categoryId: string; trancheId?: string },
  ) => {
    const { id } = await createManualTransaction(t.ctx, {
      accountId: current,
      bookingDate,
      amountMinor,
      description: 'Movement',
    });
    if (classification) await editClassification(t.ctx, id, classification);
  };
  await book('2023-01-31', 1_000_00, { categoryId: salary.id });
  return { book, salary, food, interest };
}

const read = async () => readRateStress(t.ctx, await listMortgagesOverview(t.ctx, { date: TODAY }));

describe('readRateStress', () => {
  it('has nothing to try with no debt', async () => {
    await createSecuredMortgage(t.ctx, { name: 'Home' });

    expect(await read()).toEqual({ kind: 'noDebt' });
  });

  it('has nothing to try while a loan has no FX rate', async () => {
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedTranche(home.id, 'Euro loan', 100_000_00, { currency: 'EUR' });

    expect(await read()).toEqual({ kind: 'noFxRate' });
  });

  it("reads every Mortgage's debt by rate type, and the last 12 months", async () => {
    const { book, salary, food, interest } = await household();
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const later = await seedTranche(home.id, 'Later', 400_000_00);
    await seedTranche(home.id, 'Sooner', 300_000_00, { maturityDate: '2028-03-31' });
    const saron = await seedTranche(chalet.id, 'Saron', 300_000_00, {
      rateType: 'saron',
      maturityDate: '2027-01-01',
    });
    // The day before the 12 months, then their first and last days.
    await book('2025-06-30', -9_999_00, { categoryId: interest.id, trancheId: later.id });
    await book('2025-07-01', -8_000_00, { categoryId: interest.id, trancheId: later.id });
    await book(TODAY, -4_000_00, { categoryId: interest.id, trancheId: saron.id });
    await book('2026-01-31', 90_000_00, { categoryId: salary.id });
    await book('2026-02-01', -50_000_00, { categoryId: food.id });
    await book('2026-02-02', -700_00);

    expect(await read()).toEqual({
      kind: 'ready',
      owedMinor: 1_000_000_00,
      saronMinor: 300_000_00,
      notInTrancheMinor: 0,
      nextFixed: { owedMinor: 300_000_00, maturityDate: '2028-03-31' },
      year: {
        from: '2025-07-01',
        to: TODAY,
        interestMinor: 12_000_00,
        profitMinor: 28_000_00,
        unclassifiedMinor: -700_00,
        effectiveRateBasisPoints: 120,
        withheld: null,
      },
    });
  });

  it('says what of the debt is in no Tranche', async () => {
    const { book, interest } = await household();
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const accountId = await seedAccount('Loan', { opening: -500_000_00 });
    const tranche = await addTranche(t.ctx, home.id, {
      accountId,
      rateType: 'saron',
      rateBasisPoints: 80,
      startDate: OPENING_DATE,
      maturityDate: null,
      amountBorrowedMinor: 450_000_00,
    });
    await book('2026-01-31', -6_000_00, { categoryId: interest.id, trancheId: tranche.id });

    expect(await read()).toMatchObject({
      owedMinor: 500_000_00,
      saronMinor: 450_000_00,
      notInTrancheMinor: 50_000_00,
      nextFixed: null,
    });
  });

  it('withholds the comparison while the Transactions cover too little of the 12 months', async () => {
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const tranche = await seedTranche(home.id, 'Loan', 500_000_00);
    const current = await seedAccount('Current', { kind: 'current' });
    const interest = await category('expense', 'Mortgage interest');
    const { id } = await createManualTransaction(t.ctx, {
      accountId: current,
      bookingDate: '2026-03-31',
      amountMinor: -1_500_00,
      description: 'Interest',
    });
    await editClassification(t.ctx, id, { categoryId: interest.id, trancheId: tranche.id });

    expect(await read()).toMatchObject({ year: { withheld: { kind: 'shortData' } } });
  });

  it('withholds it when the debt is over a tenth above its average over the 12 months', async () => {
    const { book, interest } = await household();
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const first = await seedTranche(home.id, 'First', 500_000_00);
    await seedTranche(home.id, 'New', 200_000_00, { startDate: '2026-04-01' });
    await book('2026-01-31', -6_000_00, { categoryId: interest.id, trancheId: first.id });

    expect(await read()).toMatchObject({
      owedMinor: 700_000_00,
      year: { withheld: { kind: 'debtGrew' } },
    });
  });

  it('names the Mortgages that owe something with no interest booked', async () => {
    const { book, interest } = await household();
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const paid = await seedTranche(home.id, 'Paid', 500_000_00);
    await seedTranche(chalet.id, 'Unpaid', 100_000_00);
    await book('2026-01-31', -6_000_00, { categoryId: interest.id, trancheId: paid.id });

    expect(await read()).toMatchObject({
      year: { withheld: { kind: 'noInterest', mortgages: ['Chalet'] } },
    });
  });

  it.each([
    ['withholds it when an expense has no FX rate, as the Profit leaves it out', true],
    ['still compares when only Unclassified money has none, as it is not in Profit', false],
  ])('%s', async (_, isClassified) => {
    const { book, food, interest } = await household();
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const tranche = await seedTranche(home.id, 'Loan', 500_000_00);
    await book('2026-01-31', -6_000_00, { categoryId: interest.id, trancheId: tranche.id });
    const euros = await seedAccount('Euros', { kind: 'current', currency: 'EUR' });
    const { id } = await createManualTransaction(t.ctx, {
      accountId: euros,
      bookingDate: '2026-02-01',
      amountMinor: -900_00,
      description: 'Holiday',
    });
    if (isClassified) await editClassification(t.ctx, id, { categoryId: food.id });

    expect(await read()).toMatchObject({
      year: { withheld: isClassified ? { kind: 'noFxRate' } : null },
    });
  });

  it('still compares after a Refinancing, though the new Tranche has no interest yet', async () => {
    const { book, interest } = await household();
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const old = await seedTranche(home.id, 'Loan', 500_000_00, { maturityDate: '2026-05-31' });
    await book('2026-03-31', -6_000_00, { categoryId: interest.id, trancheId: old.id });
    await addTranche(t.ctx, home.id, {
      accountId: old.accountId,
      replacesTrancheId: old.id,
      rateType: 'saron',
      rateBasisPoints: 80,
      startDate: '2026-06-01',
      maturityDate: null,
      amountBorrowedMinor: null,
    });

    expect(await read()).toMatchObject({
      owedMinor: 500_000_00,
      saronMinor: 500_000_00,
      nextFixed: null,
      year: { withheld: null },
    });
  });
});
