import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { editClassification } from '../transactions/classification';
import { createManualTransaction } from '../transactions/manual';
import { splitTransaction } from '../transactions/split';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { seedEurRates } from '@test/support/fx';
import {
  addTranche,
  getMortgageSummary,
  listMortgageDrill,
  readMortgageOverPeriod,
  type TrancheInput,
} from '.';

/** A Mortgage over a Period (spec #445): its Principal repayments, per Tranche and in total. */

const t = setupTestDatabase();

async function seedAccount(
  name: string,
  kind: 'current' | 'loan',
  currency = 'CHF',
): Promise<string> {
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

function fixedTerms(accountId: string): TrancheInput {
  return {
    accountId,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2023-01-01',
    maturityDate: '2034-01-01',
    amountBorrowedMinor: 50_000_000,
  };
}

/** A loan Account holding one Tranche, which borrowed what the Account opened at. */
async function seedTranche(mortgageId: string, name: string, currency = 'CHF') {
  const loan = await seedAccount(name, 'loan', currency);
  return addTranche(t.ctx, mortgageId, fixedTerms(loan));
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

/** A whole bank debit linked as a Transfer to the Tranche's loan Account; that side's id. */
async function repayWhole(
  from: string,
  tranche: Tranche,
  bookingDate: string,
  amountMinor: number,
): Promise<string> {
  const debit = await manual(from, bookingDate, -amountMinor);
  const credit = await manual(tranche.accountId, bookingDate, amountMinor);
  await linkTransfer(t.ctx, { sides: [transactionSide(debit.id), transactionSide(credit.id)] });
  return credit.id;
}

/** A debit split into two lines, the first linked as a Transfer to the Tranche; the Tranche side's id. */
async function repaySplit(
  from: string,
  tranche: Tranche,
  bookingDate: string,
  principalMinor: number,
  otherMinor: number,
): Promise<string> {
  const debit = await manual(from, bookingDate, -(principalMinor + otherMinor));
  const group = await createCategoryGroup(t.ctx, {
    name: `Housing ${bookingDate}`,
    type: 'expense',
  });
  const category = await createCategory(t.ctx, { groupId: group.id, name: 'Interest' });
  const split = await splitTransaction(t.ctx, debit.id, [
    { amountMinor: -principalMinor, categoryId: category.id },
    { amountMinor: -otherMinor, categoryId: category.id },
  ]);
  const credit = await manual(tranche.accountId, bookingDate, principalMinor);
  await linkTransfer(t.ctx, {
    sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(credit.id)],
  });
  return credit.id;
}

async function netWorthOn(date: string): Promise<number> {
  const balances = await listAccountBalances(t.ctx, { date });
  return balances.reduce((sum, balance) => sum + (balance.chf?.amountMinor ?? 0), 0);
}

describe('Principal repayments', () => {
  it("lower the Tranche's balance and leave Net worth unchanged, whole or by Split line", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current');
    const tranche = await seedTranche(mortgage.id, 'Fixed 10y');
    const before = await netWorthOn('2024-01-31');

    await repayWhole(current, tranche, '2024-02-28', 1_000_000);
    await repaySplit(current, tranche, '2024-03-28', 500_000, 120_000);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-03-31' });
    expect(summary.tranches[0]!.balanceMinor).toBe(-50_000_000 + 1_000_000 + 500_000);
    // Only the split's other line (not a Transfer) leaves the household.
    expect(await netWorthOn('2024-03-31')).toBe(before - 120_000);
  });
});

describe('A Mortgage over a Period', () => {
  it("reads from the preset's start, cut to the first Transaction, to today", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current');
    const tranche = await seedTranche(mortgage.id, 'Fixed 10y');
    await repayWhole(current, tranche, '2023-11-30', 1_000_000);

    const read = (preset: 'year-to-date' | 'all-time') =>
      readMortgageOverPeriod(t.ctx, mortgage.id, { preset, today: '2024-06-30' });

    expect(await read('year-to-date')).toMatchObject({
      id: mortgage.id,
      name: 'Home',
      preset: 'year-to-date',
      from: '2024-01-01',
      to: '2024-06-30',
    });
    expect(await read('all-time')).toMatchObject({ from: '2023-11-30', to: '2024-06-30' });
  });

  it('sums the Principal repayments in the Period per Tranche and in total, whole and split', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current');
    const fixed = await seedTranche(mortgage.id, 'Fixed 10y');
    const saron = await seedTranche(mortgage.id, 'SARON');
    await repayWhole(current, fixed, '2024-02-28', 9_999);
    const whole = await repayWhole(current, fixed, '2024-04-30', 1_000_000);
    const split = await repaySplit(current, fixed, '2024-05-31', 500_000, 120_000);
    const other = await repayWhole(current, saron, '2024-06-30', 200_000);
    // Money taken out of a Tranche is no repayment.
    await manual(fixed.accountId, '2024-05-15', -300_000);

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'rolling-90-days',
      today: '2024-06-30',
    });

    expect(period.from).toBe('2024-04-02');
    expect(period.tranches).toEqual([
      expect.objectContaining({
        id: fixed.id,
        name: 'Fixed 10y',
        accountId: fixed.accountId,
        accountName: 'Fixed 10y',
        currency: 'CHF',
        principalRepayments: {
          amountMinor: 1_500_000,
          chfAmountMinor: 1_500_000,
          transactionIds: [split, whole],
        },
      }),
      expect.objectContaining({
        id: saron.id,
        principalRepayments: {
          amountMinor: 200_000,
          chfAmountMinor: 200_000,
          transactionIds: [other],
        },
      }),
    ]);
    expect(period.principalRepayments).toEqual({
      chfAmountMinor: 1_700_000,
      transactionIds: [other, split, whole],
    });
  });

  it('counts the repayments naming each Tranche of one loan Account, and none naming no Tranche', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current');
    const loan = await seedAccount('Mortgage account', 'loan');
    const first = await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    const second = await addTranche(t.ctx, mortgage.id, {
      ...fixedTerms(loan),
      startDate: '2024-01-01',
      amountBorrowedMinor: 10_000_000,
    });
    const both = { ...first, accountId: loan };
    const repaysFirst = await repayWhole(current, both, '2024-03-31', 1_000_000);
    const repaysSecond = await repayWhole(current, both, '2024-04-30', 400_000);
    await repayWhole(current, both, '2024-05-31', 50_000);
    await editClassification(t.ctx, repaysFirst, { trancheId: first.id });
    await editClassification(t.ctx, repaysSecond, { trancheId: second.id });

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      preset: 'year-to-date',
      today: '2024-06-30',
    });

    expect(
      period.tranches.map((tranche) => [tranche.id, tranche.principalRepayments.transactionIds]),
    ).toEqual([
      [first.id, [repaysFirst]],
      [second.id, [repaysSecond]],
    ]);
    expect(period.principalRepayments.chfAmountMinor).toBe(1_400_000);
  });

  it('converts each repayment to CHF at its booking date, unknown without a rate', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const euros = await seedAccount('Euros', 'current', 'EUR');
    const tranche = await seedTranche(mortgage.id, 'Euro tranche', 'EUR');
    await seedEurRates(t.ctx, [
      ['2024-03-29', '0.95'],
      ['2024-04-30', '0.90'],
    ]);
    await repayWhole(euros, tranche, '2024-04-15', 100_000);
    await repayWhole(euros, tranche, '2024-05-15', 100_000);

    const read = (preset: 'year-to-date' | 'all-time', today: string) =>
      readMortgageOverPeriod(t.ctx, mortgage.id, { preset, today });

    const known = await read('year-to-date', '2024-06-30');
    expect(known.tranches[0]!.principalRepayments).toMatchObject({
      amountMinor: 200_000,
      chfAmountMinor: 95_000 + 90_000,
    });
    expect(known.principalRepayments.chfAmountMinor).toBe(185_000);

    await repayWhole(euros, tranche, '2024-01-15', 100_000);
    const unknown = await read('year-to-date', '2024-06-30');
    expect(unknown.tranches[0]!.principalRepayments.chfAmountMinor).toBeNull();
    expect(unknown.principalRepayments.chfAmountMinor).toBeNull();
  });

  it('refuses an unknown Mortgage and an unknown preset', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });

    await expect(
      readMortgageOverPeriod(t.ctx, 'nope', { preset: 'all-time', today: '2024-06-30' }),
    ).rejects.toMatchObject({ code: 'not_found' });
    await expect(
      readMortgageOverPeriod(t.ctx, mortgage.id, {
        preset: 'forever' as 'all-time',
        today: '2024-06-30',
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });
});

describe("A Mortgage figure's Drill-down", () => {
  it("lists the Transactions behind a Tranche's figure, or the whole Mortgage's", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current');
    const fixed = await seedTranche(mortgage.id, 'Fixed 10y');
    const saron = await seedTranche(mortgage.id, 'SARON');
    await repayWhole(current, fixed, '2023-12-28', 9_999);
    const whole = await repayWhole(current, fixed, '2024-04-30', 1_000_000);
    const split = await repaySplit(current, saron, '2024-05-31', 500_000, 120_000);
    const reading = { preset: 'year-to-date', today: '2024-06-30' } as const;

    const tranche = await listMortgageDrill(t.ctx, mortgage.id, {
      ...reading,
      figure: 'principalRepayments',
      trancheId: fixed.id,
    });
    const total = await listMortgageDrill(t.ctx, mortgage.id, {
      ...reading,
      figure: 'principalRepayments',
    });

    expect(tranche).toMatchObject({
      period: { id: mortgage.id, name: 'Home', from: '2024-01-01', to: '2024-06-30' },
      figure: 'principalRepayments',
      tranche: { id: fixed.id, accountId: fixed.accountId, accountName: 'Fixed 10y' },
      chfAmountMinor: 1_000_000,
    });
    expect(tranche.transactions.map((transaction) => transaction.id)).toEqual([whole]);
    expect(total).toMatchObject({ tranche: null, chfAmountMinor: 1_500_000 });
    expect(total.transactions.map((transaction) => transaction.id)).toEqual([split, whole]);
  });

  it('refuses a Tranche of another Mortgage and an unknown figure', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const other = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const elsewhere = await seedTranche(other.id, 'Chalet tranche');
    const reading = { preset: 'year-to-date', today: '2024-06-30' } as const;

    await expect(
      listMortgageDrill(t.ctx, mortgage.id, {
        ...reading,
        figure: 'principalRepayments',
        trancheId: elsewhere.id,
      }),
    ).rejects.toMatchObject({ code: 'not_found', message: 'Tranche not found' });
    await expect(
      listMortgageDrill(t.ctx, mortgage.id, {
        ...reading,
        figure: 'everything' as 'principalRepayments',
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });
});
