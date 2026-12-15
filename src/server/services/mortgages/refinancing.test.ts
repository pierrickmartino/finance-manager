import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { createManualTransaction } from '../transactions/manual';
import { splitTransaction } from '../transactions/split';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { addTranche, getMortgageSummary, readMortgageOverPeriod, type TrancheInput } from '.';

/**
 * A Refinancing (spec #445, GLOSSARY: Refinancing, ADR-0043): at a Maturity date, a new Tranche of
 * the same Mortgage takes over what the old one still owes; the old one closes at zero and stays
 * listed. At another loan Account a Transfer repays the old one; in the same Account no money
 * moves.
 */

const t = setupTestDatabase();

const BORROWED = 50_000_000;

/** A loan Account whose own opening balance is `openingBalanceMinor` on 2019-06-30. */
async function seedLoan(
  name: string,
  bankId: string,
  openingBalanceMinor: number,
): Promise<string> {
  const account = await createAccount(t.ctx, {
    bankId,
    name,
    kind: 'loan',
    currency: 'CHF',
    openingBalanceMinor,
    openingDate: '2019-06-30',
  });
  return account.id;
}

function fixedTerms(accountId: string, terms: Partial<TrancheInput> = {}): TrancheInput {
  return {
    accountId,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2019-06-30',
    maturityDate: '2024-06-30',
    amountBorrowedMinor: BORROWED,
    ...terms,
  };
}

/** A loan Account holding one Tranche; it borrowed by its opening balance unless `terms` say. */
async function seedTranche(
  mortgageId: string,
  name: string,
  bankId: string,
  terms: Partial<TrancheInput> = {},
  openingBalanceMinor = -BORROWED,
): Promise<string> {
  const loan = await seedLoan(name, bankId, openingBalanceMinor);
  await addTranche(t.ctx, mortgageId, fixedTerms(loan, terms));
  return loan;
}

/** The new Tranche's terms: it starts on the old one's Maturity date. */
const RENEWED_TERMS = {
  rateBasisPoints: 180,
  startDate: '2024-06-30',
  maturityDate: '2034-06-30',
} as const;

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

/**
 * A Mortgage whose old Tranche is refinanced on its Maturity date by a new one in another loan
 * Account at `newBank`, which borrows what it repays: its Account opens at zero and the Transfer
 * takes the debt out of it.
 */
async function refinance(newBank: string) {
  const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
  const oldBank = await createBank(t.ctx, { name: 'Cantonal Bank' });
  const renewedBank =
    newBank === oldBank.name ? oldBank : await createBank(t.ctx, { name: newBank });
  const old = await seedTranche(mortgage.id, 'Fixed 5y', oldBank.id);
  const renewed = await seedTranche(mortgage.id, 'Fixed 10y', renewedBank.id, RENEWED_TERMS, 0);
  await transfer(renewed, old, '2024-06-30', BORROWED);
  return { mortgage, old, renewed };
}

describe.each([
  ['at the same Bank', 'Cantonal Bank'],
  ['at a different Bank', 'Online Bank'],
])('A Refinancing at another loan Account %s', (_, newBank) => {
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
    expect((await getMortgageSummary(t.ctx, mortgage.id)).notInTranche).toEqual([]);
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
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const bank = await createBank(t.ctx, { name: 'Cantonal Bank' });
    const old = await seedTranche(mortgage.id, 'Fixed 5y', bank.id);
    const renewed = await seedTranche(mortgage.id, 'Fixed 10y', bank.id, RENEWED_TERMS, 0);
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

describe('A Refinancing within the same loan Account', () => {
  /** One loan Account holding the old Tranche, 1'000'000 of it repaid in 2020. */
  async function seedOld() {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const bank = await createBank(t.ctx, { name: 'Cantonal Bank' });
    const loan = await seedLoan('Mortgage account', bank.id, -BORROWED);
    const old = await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    await createManualTransaction(t.ctx, {
      accountId: loan,
      bookingDate: '2020-06-30',
      amountMinor: 1_000_000,
      description: 'Principal repayment',
    });
    return { mortgage, loan, old };
  }

  it('takes over the old Tranche’s balance on its start date, moving no money', async () => {
    const { mortgage, loan, old } = await seedOld();

    const renewed = await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, { ...RENEWED_TERMS, amountBorrowedMinor: null, replacesTrancheId: old.id }),
    );

    expect(renewed).toMatchObject({ amountBorrowedMinor: 49_000_000, replacesTrancheId: old.id });
    const on = async (date: string) => {
      const summary = await getMortgageSummary(t.ctx, mortgage.id, { date });
      return {
        tranches: summary.tranches.map(({ id, balanceMinor, isClosed }) => [
          id,
          balanceMinor,
          isClosed,
        ]),
        outstanding: summary.outstandingBalanceMinor,
        notInTranche: summary.notInTranche,
      };
    };
    expect(await on('2024-06-29')).toEqual({
      tranches: [
        [old.id, -49_000_000, false],
        [renewed.id, 0, false],
      ],
      outstanding: -49_000_000,
      notInTranche: [],
    });
    expect(await on('2024-06-30')).toEqual({
      tranches: [
        [old.id, 0, true],
        [renewed.id, -49_000_000, false],
      ],
      outstanding: -49_000_000,
      notInTranche: [],
    });
  });

  it('counts a later repayment naming no Tranche for the new one, the only one still open', async () => {
    const { mortgage, loan, old } = await seedOld();
    const renewed = await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, { ...RENEWED_TERMS, amountBorrowedMinor: null, replacesTrancheId: old.id }),
    );
    const repaid = await createManualTransaction(t.ctx, {
      accountId: loan,
      bookingDate: '2024-09-30',
      amountMinor: 2_000_000,
      description: 'Principal repayment',
    });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-12-31',
    });

    expect(summary.tranches.map((tranche) => tranche.balanceMinor)).toEqual([0, -47_000_000]);
    expect(period.tranches.map((tranche) => [tranche.id, tranche.principalRepayments])).toEqual([
      [old.id, { amountMinor: 0, chfAmountMinor: 0, transactionIds: [] }],
      [
        renewed.id,
        { amountMinor: 2_000_000, chfAmountMinor: 2_000_000, transactionIds: [repaid.id] },
      ],
    ]);
  });

  it('counts a repayment naming no Tranche on its start date once, for the new Tranche only', async () => {
    const { mortgage, loan, old } = await seedOld();
    await createManualTransaction(t.ctx, {
      accountId: loan,
      bookingDate: '2024-06-30',
      amountMinor: 2_000_000,
      description: 'Principal repayment',
    });

    const renewed = await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, { ...RENEWED_TERMS, amountBorrowedMinor: null, replacesTrancheId: old.id }),
    );

    expect(renewed.amountBorrowedMinor).toBe(49_000_000);
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary.tranches.map((tranche) => tranche.balanceMinor)).toEqual([0, -47_000_000]);
    expect(summary.outstandingBalanceMinor).toBe(-47_000_000);
    expect(summary.notInTranche).toEqual([]);
  });

  it('borrows the amount given, when given', async () => {
    const { mortgage, loan, old } = await seedOld();

    const renewed = await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, {
        ...RENEWED_TERMS,
        amountBorrowedMinor: 40_000_000,
        replacesTrancheId: old.id,
      }),
    );

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches.map((tranche) => tranche.balanceMinor)).toEqual([0, -40_000_000]);
    expect(renewed.amountBorrowedMinor).toBe(40_000_000);
    expect(summary.notInTranche).toMatchObject([{ accountId: loan, balanceMinor: -9_000_000 }]);
  });

  it('refuses to replace a Tranche of another Account, one already replaced, or a later one', async () => {
    const { mortgage, loan, old } = await seedOld();
    const bank = await createBank(t.ctx, { name: 'Online Bank' });
    const elsewhere = await seedLoan('Other loan', bank.id, 0);
    const replace = (accountId: string, terms: Partial<TrancheInput> = {}) =>
      addTranche(
        t.ctx,
        mortgage.id,
        fixedTerms(accountId, {
          ...RENEWED_TERMS,
          amountBorrowedMinor: null,
          replacesTrancheId: old.id,
          ...terms,
        }),
      );

    await expect(replace(elsewhere)).rejects.toMatchObject({
      fieldErrors: {
        replacesTrancheId:
          'Only a Tranche in the same loan Account can be replaced: refinance another by a Transfer',
      },
    });
    await expect(replace(loan, { startDate: '2019-06-30' })).rejects.toMatchObject({
      fieldErrors: {
        replacesTrancheId: 'The start date must be after the start of the Tranche it replaces',
      },
    });
    await replace(loan);
    await expect(replace(loan, { startDate: '2025-01-01' })).rejects.toMatchObject({
      fieldErrors: { replacesTrancheId: 'This Tranche is already replaced' },
    });
  });
});
