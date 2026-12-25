import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { addTranche } from '../mortgages';
import { splitTransaction } from '../transactions';
import { createTaxGroup, markCategory, readTaxDrill, readTaxFile } from '.';

/** The Tax file's Mortgage interest (GLOSSARY, spec #541). Amounts are CHF minor units. */

const t = setupTestDatabase();
const TODAY = '2026-03-20';

const read = (year = 2025) => readTaxFile(t.ctx, { year, today: TODAY });

/** A Tranche of the Mortgage, on a loan Account of its own. */
async function seedTranche(mortgageId: string, name: string, currency = 'CHF'): Promise<string> {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  const loan = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind: 'loan',
    currency,
    openingBalanceMinor: -500_000_00,
    openingDate: '2023-01-01',
  });
  const tranche = await addTranche(t.ctx, mortgageId, {
    accountId: loan.id,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2023-01-01',
    maturityDate: '2034-01-01',
    amountBorrowedMinor: 500_000_00,
  });
  return tranche.id;
}

/** A Mortgage of one Tranche, and an Expense Category "Bank costs" marked with a Tax group. */
async function household() {
  const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
  const tranche = await seedTranche(home.id, 'Fixed');
  const group = await createCategoryGroup(t.ctx, { name: 'Costs', type: 'expense' });
  const costs = await createCategory(t.ctx, { groupId: group.id, name: 'Bank costs' });
  const taxGroup = await createTaxGroup(t.ctx, { name: 'Debts' });
  await markCategory(t.ctx, costs.id, { taxGroupId: taxGroup.id });
  const main = await seedAccount(t.ctx, 'Main');
  return { home, tranche, costs: costs.id, taxGroup: taxGroup.id, main };
}

/** Books a cost under a Category, naming a Tranche for Mortgage interest; returns its id. */
async function pay(
  account: Account,
  bookingDate: string,
  amountMinor: number,
  classify: { categoryId: string; trancheId?: string },
): Promise<string> {
  const [id] = await seedClassified(t.ctx, account, [{ bookingDate, amountMinor, classify }]);
  return id!;
}

describe('Mortgage interest', () => {
  it('totals what was booked in the year for each Mortgage, over its Tranches', async () => {
    const { home, tranche, costs, main } = await household();
    const saron = await seedTranche(home.id, 'SARON');
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const alpine = await seedTranche(chalet.id, 'Alpine');
    await createSecuredMortgage(t.ctx, { name: 'Without interest' });
    const interest = (trancheId: string) => ({ categoryId: costs, trancheId });
    await pay(main, '2024-12-31', -1_00, interest(tranche));
    await pay(main, '2025-01-01', -600_00, interest(tranche));
    await pay(main, '2025-06-30', -400_50, interest(saron));
    // A refund
    await pay(main, '2025-07-01', 50_00, interest(saron));
    await pay(main, '2025-12-31', -300_00, interest(alpine));
    await pay(main, '2026-01-01', -7_00, interest(alpine));

    // Home -600.00 - 400.50 + 50.00
    expect((await read()).mortgageInterest).toEqual([
      { id: chalet.id, name: 'Chalet', chfMinor: -300_00, unconvertedCount: 0 },
      { id: home.id, name: 'Home', chfMinor: -950_50, unconvertedCount: 0 },
    ]);
  });

  it('stays out of the Tax group its Category is marked with, which says how much', async () => {
    const { home, tranche, costs, main } = await household();
    await pay(main, '2025-03-31', -600_00, { categoryId: costs, trancheId: tranche });
    // The same Category, naming no Tranche
    await pay(main, '2025-04-30', -25_00, { categoryId: costs });

    const { taxGroups, mortgageInterest, ungroupedCategories } = await read();
    expect(taxGroups).toMatchObject([
      {
        name: 'Debts',
        chfMinor: -25_00,
        mortgageInterestLeftOut: { chfMinor: -600_00, unconvertedCount: 0 },
        categories: [{ name: 'Bank costs', chfMinor: -25_00, accounts: [{ chfMinor: -25_00 }] }],
      },
    ]);
    expect(mortgageInterest).toMatchObject([{ id: home.id, chfMinor: -600_00 }]);
    expect(ungroupedCategories).toEqual([]);
  });

  it('is told apart line by line in a Split payment', async () => {
    const { home, tranche, costs, main } = await household();
    const id = await pay(main, '2025-03-31', -1_000_00, { categoryId: costs });
    await splitTransaction(t.ctx, id, [
      { amountMinor: -700_00, categoryId: costs, trancheId: tranche },
      { amountMinor: -300_00, categoryId: costs },
    ]);

    const { taxGroups, mortgageInterest } = await read();
    expect(taxGroups).toMatchObject([
      { chfMinor: -300_00, mortgageInterestLeftOut: { chfMinor: -700_00 } },
    ]);
    expect(mortgageInterest).toMatchObject([{ id: home.id, chfMinor: -700_00 }]);
  });

  it('is in no list of Categories when its Category has no Tax group', async () => {
    const { home, tranche, costs, main } = await household();
    await markCategory(t.ctx, costs, { taxGroupId: null });
    await pay(main, '2025-03-31', -600_00, { categoryId: costs, trancheId: tranche });

    const { taxGroups, mortgageInterest, ungroupedCategories } = await read();
    expect(taxGroups).toMatchObject([{ chfMinor: 0, mortgageInterestLeftOut: null }]);
    expect(ungroupedCategories).toEqual([]);
    expect(mortgageInterest).toMatchObject([{ id: home.id, chfMinor: -600_00 }]);
  });

  it('converts at the FX rate of its date and says what has none', async () => {
    const { home, costs } = await household();
    const euro = await seedTranche(home.id, 'Euro', 'EUR');
    await seedEurRates(t.ctx, [['2025-05-01', '0.9400']]);
    const account = await seedAccount(t.ctx, 'Euro current', 'EUR');
    const interest = { categoryId: costs, trancheId: euro };
    await pay(account, '2025-05-01', -100_00, interest);
    // Before the first rate
    await pay(account, '2025-02-01', -5_00, interest);

    const { mortgageInterest, taxGroups, rates } = await read();
    const expected = { chfMinor: -94_00, unconvertedCount: 1 };
    expect(mortgageInterest).toMatchObject([expected]);
    expect(taxGroups).toMatchObject([{ mortgageInterestLeftOut: expected }]);
    expect(rates.currencies).toMatchObject([{ currency: 'EUR' }]);
  });

  it("opens a Mortgage's total on its Transactions and Split lines", async () => {
    const { home, tranche, costs, main } = await household();
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const alpine = await seedTranche(chalet.id, 'Alpine');
    const whole = await pay(main, '2025-03-31', -600_00, {
      categoryId: costs,
      trancheId: tranche,
    });
    await pay(main, '2025-04-30', -90_00, { categoryId: costs, trancheId: alpine });
    const mixed = await pay(main, '2025-06-30', -1_000_00, { categoryId: costs });
    const { splitLines } = await splitTransaction(t.ctx, mixed, [
      { amountMinor: -700_00, categoryId: costs, trancheId: tranche },
      { amountMinor: -300_00, categoryId: costs },
    ]);

    const drill = await readTaxDrill(t.ctx, {
      year: 2025,
      today: TODAY,
      section: 'mortgage',
      id: home.id,
    });

    expect(drill).toMatchObject({
      name: 'Mortgage interest, Home',
      chfMinor: -1_300_00,
      amounts: [
        {
          transactionId: mixed,
          lineId: splitLines.find(({ amountMinor }) => amountMinor === -700_00)!.id,
        },
        { transactionId: whole, lineId: null },
      ],
    });
    // What the Tax group leaves out is not behind its total either
    const group = (await read()).taxGroups[0]!;
    expect(
      await readTaxDrill(t.ctx, { year: 2025, today: TODAY, section: 'tax-group', id: group.id }),
    ).toMatchObject({ chfMinor: -300_00, amounts: [{ transactionId: mixed }] });
  });

  it('opens nothing for a Mortgage that does not exist', async () => {
    await expect(
      readTaxDrill(t.ctx, {
        year: 2025,
        today: TODAY,
        section: 'mortgage',
        id: '00000000-0000-4000-8000-000000000000',
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});
