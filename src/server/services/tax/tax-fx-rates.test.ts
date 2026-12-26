import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createSecuredMortgage } from '@test/support/mortgages';
import { openTestAccount } from '@test/support/tax';
import { listAccountBalances } from '../accounts/balances';
import { createCategory, createCategoryGroup } from '../categories';
import { getBatchSummaries, listHistory } from '../history';
import { addTranche } from '../mortgages';
import { linkTransfer, transactionSide } from '../transfers';
import {
  createTaxGroup,
  markCategory,
  readTaxDrill,
  readTaxFile,
  setTaxFxRates,
  type TaxFxRatesInput,
} from '.';

/**
 * Converting the Tax file at Tax FX rates (ticket #549, ADR-0057), read through the whole file.
 * Amounts are minor units.
 */

const t = setupTestDatabase();
const TODAY = '2026-03-20';

const read = (year = 2025) => readTaxFile(t.ctx, { year, today: TODAY });
const setRates = (rates: Partial<TaxFxRatesInput>) =>
  setTaxFxRates(t.ctx, { year: 2025, currency: 'EUR', ...rates });

/** An EUR Account and one marked Category, with app FX rates of 0.94 in May and 0.93 at year end. */
async function household() {
  await seedEurRates(t.ctx, [
    ['2025-05-01', '0.9400'],
    ['2025-12-31', '0.9300'],
    ['2026-03-20', '0.9000'],
  ]);
  const { id: taxGroupId } = await createTaxGroup(t.ctx, { name: 'Health' });
  const group = await createCategoryGroup(t.ctx, { name: 'Costs', type: 'expense' });
  const { id: categoryId } = await createCategory(t.ctx, { groupId: group.id, name: 'Doctor' });
  await markCategory(t.ctx, categoryId, { taxGroupId });
  const euro = await seedAccount(t.ctx, 'Euro', 'EUR');
  return { taxGroupId, categoryId, euro };
}

/** EUR 100.00 spent on 1 May 2025, the only money moved: the balance is then EUR -100.00. */
async function householdSpending() {
  const seeded = await household();
  await seedClassified(t.ctx, seeded.euro, [
    {
      bookingDate: '2025-05-01',
      amountMinor: -100_00,
      classify: { categoryId: seeded.categoryId },
    },
  ]);
  return seeded;
}

describe('The average rate', () => {
  it('converts the Tax groups, and tells its Transactions so', async () => {
    const { taxGroupId } = await householdSpending();
    await setRates({ average: '0.95' });

    expect((await read()).taxGroups).toMatchObject([{ chfMinor: -95_00 }]);
    const drill = await readTaxDrill(t.ctx, {
      year: 2025,
      today: TODAY,
      section: 'tax-group',
      id: taxGroupId,
    });
    expect(drill.amounts).toMatchObject([
      { amountMinor: -100_00, chfMinor: -95_00, rate: { rateToChf: '0.95', source: 'tax' } },
    ]);
  });

  it('converts Mortgage interest and 3a contributions', async () => {
    const { categoryId, euro } = await household();
    const { id: mortgageId } = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await openTestAccount(t.ctx, 'Loan', { kind: 'loan', currency: 'EUR' });
    const { id: trancheId } = await addTranche(t.ctx, mortgageId, {
      accountId: loan.id,
      rateType: 'fixed',
      rateBasisPoints: 125,
      startDate: '2023-01-01',
      maturityDate: '2034-01-01',
      amountBorrowedMinor: 500_000_00,
    });
    const viac = await openTestAccount(t.ctx, 'Viac', { kind: '3a', currency: 'EUR' });
    const [, out] = await seedClassified(t.ctx, euro, [
      {
        bookingDate: '2025-05-01',
        amountMinor: -200_00,
        classify: { categoryId, trancheId },
      },
      { bookingDate: '2025-05-02', amountMinor: -300_00 },
    ]);
    const [into] = await seedClassified(t.ctx, viac, [
      { bookingDate: '2025-05-02', amountMinor: 300_00 },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(out!), transactionSide(into!)] });
    await setRates({ average: '0.95' });

    // 200.00 × 0.95 and 300.00 × 0.95
    expect(await read()).toMatchObject({
      mortgageInterest: [{ chfMinor: -190_00 }],
      contributions: { byHolder: [{ chfMinor: 285_00 }] },
    });
  });

  it('rounds each amount to the centime before adding them up', async () => {
    const { categoryId, euro } = await household();
    const classify = { categoryId };
    await seedClassified(t.ctx, euro, [
      { bookingDate: '2025-05-01', amountMinor: -10, classify },
      { bookingDate: '2025-05-02', amountMinor: -10, classify },
    ]);
    await setRates({ average: '0.95' });

    // Twice 0.095, so 0.10 each; together they would round to 0.19
    expect((await read()).taxGroups).toMatchObject([{ chfMinor: -20 }]);
  });

  it('holds for its own Tax year only', async () => {
    await householdSpending();
    await setRates({ year: 2024, average: '0.99', yearEnd: '0.98' });

    expect(await read()).toMatchObject({
      taxGroups: [{ chfMinor: -94_00 }],
      balances: [{ chfMinor: -93_00 }],
    });
  });
});

describe('The 31 December rate', () => {
  it('converts balances, debts and their totals', async () => {
    await seedEurRates(t.ctx, [['2025-12-31', '0.9300']]);
    await openTestAccount(t.ctx, 'Euro', { currency: 'EUR', openingBalanceMinor: 100_00 });
    await openTestAccount(t.ctx, 'Loan', {
      currency: 'EUR',
      kind: 'loan',
      openingBalanceMinor: -1_000_00,
    });
    await setRates({ yearEnd: '0.92' });

    const rate = { rateToChf: '0.92', source: 'tax' };
    expect(await read()).toMatchObject({
      balances: [{ balanceMinor: 100_00, chfMinor: 92_00, rate }],
      debts: [{ balanceMinor: -1_000_00, chfMinor: -920_00, rate }],
      heldTotals: { balances: { chfMinor: 92_00 }, debts: { chfMinor: -920_00 } },
    });
  });

  it("never converts the current year's balances, which take today's FX rate", async () => {
    const { categoryId, euro } = await household();
    await seedClassified(t.ctx, euro, [
      { bookingDate: '2026-02-02', amountMinor: -100_00, classify: { categoryId } },
    ]);
    await setRates({ year: 2026, average: '0.95', yearEnd: '0.92' });

    expect(await read(2026)).toMatchObject({
      taxGroups: [{ chfMinor: -95_00 }],
      balances: [{ chfMinor: -90_00, rate: { rateToChf: '0.9', source: 'fx' } }],
    });
  });
});

describe('A missing Tax FX rate', () => {
  it('falls back to the FX rate of its own date, without the other', async () => {
    await householdSpending();

    // Neither: 0.94 on the day it was booked, 0.93 at the end of the year
    expect(await read()).toMatchObject({
      taxGroups: [{ chfMinor: -94_00 }],
      balances: [{ chfMinor: -93_00, rate: { source: 'fx' } }],
    });
    await setRates({ average: '0.95' });
    expect(await read()).toMatchObject({
      taxGroups: [{ chfMinor: -95_00 }],
      balances: [{ chfMinor: -93_00, rate: { source: 'fx' } }],
    });
    await setRates({ average: null, yearEnd: '0.92' });
    expect(await read()).toMatchObject({
      taxGroups: [{ chfMinor: -94_00 }],
      balances: [{ chfMinor: -92_00, rate: { source: 'tax' } }],
    });
  });

  it('needs no FX rate where there is a Tax FX rate', async () => {
    await openTestAccount(t.ctx, 'Euro', { currency: 'EUR', openingBalanceMinor: 100_00 });
    expect((await read()).heldTotals.balances).toEqual({ chfMinor: 0, unconvertedCount: 1 });

    await setRates({ yearEnd: '0.92' });
    expect((await read()).heldTotals.balances).toEqual({ chfMinor: 92_00, unconvertedCount: 0 });
  });

  const missing = async (year = 2025) =>
    (await read(year)).problems.filter(({ kind }) => kind === 'missing_tax_fx_rate');

  it('is a problem of the Tax year, until it is entered', async () => {
    await householdSpending();
    const problem = { kind: 'missing_tax_fx_rate', year: 2025, currency: 'EUR' };
    expect(await missing()).toEqual([{ ...problem, missing: ['average', 'yearEnd'] }]);

    await setRates({ average: '0.95' });
    expect(await missing()).toEqual([{ ...problem, missing: ['yearEnd'] }]);
    await setRates({ yearEnd: '0.92' });
    expect(await missing()).toEqual([]);
  });

  it('is no problem when nothing takes it', async () => {
    await openTestAccount(t.ctx, 'Euro', { currency: 'EUR', openingBalanceMinor: 100_00 });

    // A balance alone needs no average rate, and today's balance no 31 December rate
    expect(await missing()).toMatchObject([{ missing: ['yearEnd'] }]);
    expect(await missing(2026)).toEqual([]);
  });
});

describe('The rates asked for', () => {
  it('are those of the foreign Currencies used in the Tax year, with what was entered', async () => {
    const { categoryId, euro } = await household();
    const dollar = await seedAccount(t.ctx, 'Dollar', 'USD');
    const main = await seedAccount(t.ctx, 'Main');
    const classify = { categoryId };
    await seedClassified(t.ctx, main, [
      { bookingDate: '2025-05-01', amountMinor: -1_00, classify },
    ]);
    await seedClassified(t.ctx, euro, [
      { bookingDate: '2025-05-01', amountMinor: -1_00, classify },
    ]);
    await seedClassified(t.ctx, dollar, [
      { bookingDate: '2026-02-02', amountMinor: -1_00, classify },
    ]);
    await setRates({ average: '0.9500' });

    expect((await read(2024)).rates).toEqual({ currencies: [] });
    expect((await read(2025)).rates).toEqual({
      currencies: [{ currency: 'EUR', average: '0.95', yearEnd: null }],
    });
    expect((await read(2026)).rates).toMatchObject({
      currencies: [{ currency: 'EUR', average: null }, { currency: 'USD' }],
    });
  });
});

describe('Entering a Tax FX rate', () => {
  const entered = async () => (await read()).rates.currencies;

  it('enters, corrects and removes each rate without touching the other', async () => {
    await householdSpending();
    await setRates({ average: '0.95' });
    await setRates({ yearEnd: '0.92' });
    expect(await entered()).toEqual([{ currency: 'EUR', average: '0.95', yearEnd: '0.92' }]);

    await setRates({ average: '0.9512' });
    expect(await entered()).toEqual([{ currency: 'EUR', average: '0.9512', yearEnd: '0.92' }]);
    await setRates({ yearEnd: null });
    expect(await entered()).toEqual([{ currency: 'EUR', average: '0.9512', yearEnd: null }]);
    await setRates({ average: null });
    expect(await entered()).toEqual([{ currency: 'EUR', average: null, yearEnd: null }]);
  });

  it.each(['0', '0.0000', '-0.95', 'abc', '', '1000', '0.12345678901'])(
    'refuses "%s" as a rate',
    async (rate) => {
      await expect(setRates({ average: rate })).rejects.toMatchObject({
        code: 'validation',
        fieldErrors: { average: expect.any(String) },
      });
      await expect(setRates({ yearEnd: rate })).rejects.toMatchObject({ code: 'validation' });
    },
  );

  it('refuses a rate for CHF', async () => {
    await expect(setRates({ currency: 'CHF', average: '1' })).rejects.toMatchObject({
      code: 'validation',
    });
  });

  it('records every change in the History', async () => {
    const history = () => listHistory(t.ctx, { entityType: 'tax_fx_rate' });
    await setRates({ average: '0.95' });
    expect(await history()).toHaveLength(3);
    expect(await history()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'taxYear', before: null, after: 2025 }),
        expect.objectContaining({ field: 'currency', before: null, after: 'EUR' }),
        expect.objectContaining({ field: 'average', before: null, after: '0.95' }),
      ]),
    );

    await setRates({ average: '0.96' });
    const [corrected] = await history();
    expect(corrected).toMatchObject({ field: 'average', before: '0.95', after: '0.96' });
    expect(await getBatchSummaries(t.ctx, [corrected!.batchId])).toEqual({
      [corrected!.batchId]: 'Tax FX rates of EUR for 2025',
    });

    // Saving the same rate again changes nothing
    await setRates({ average: '0.96' });
    expect(await history()).toHaveLength(4);

    await setRates({ average: null });
    expect(await history()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'average', before: '0.96', after: null }),
      ]),
    );
  });

  it('changes no figure outside the Tax file', async () => {
    await householdSpending();
    const before = await listAccountBalances(t.ctx, { date: '2025-12-31' });
    await setRates({ average: '0.95', yearEnd: '0.92' });

    expect(await listAccountBalances(t.ctx, { date: '2025-12-31' })).toEqual(before);
    expect(before.find(({ account }) => account.name === 'Euro')).toMatchObject({
      chf: { amountMinor: -93_00 },
    });
  });
});
