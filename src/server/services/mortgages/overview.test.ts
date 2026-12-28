import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createRealEstate, recordValuation } from '../real-estate';
import { addTranche, createMortgage, listMortgagesOverview, pledgeAccount } from '.';

/** The Mortgages page's overview: every Real Estate with its Mortgages, read on one date. */

const t = setupTestDatabase();

const DATE = '2026-06-30';

async function seedAccount(
  name: string,
  kind: 'loan' | '3a',
  openingBalanceMinor: number,
  currency = 'CHF',
): Promise<string> {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind,
    currency,
    openingBalanceMinor,
    openingDate: '2023-01-01',
  });
  return account.id;
}

async function seedRealEstate(name: string, valueMinor: number | null): Promise<string> {
  const realEstate = await createRealEstate(t.ctx, { name });
  if (valueMinor !== null) {
    await recordValuation(t.ctx, realEstate.id, { date: '2023-01-01', amountMinor: valueMinor });
  }
  return realEstate.id;
}

/** A loan Account owing `owedMinor`, holding one fixed Tranche that borrowed it. */
async function seedTranche(
  mortgageId: string,
  name: string,
  owedMinor: number,
  maturityDate: string | null,
  currency = 'CHF',
) {
  const loan = await seedAccount(name, 'loan', -owedMinor, currency);
  return addTranche(t.ctx, mortgageId, {
    accountId: loan,
    rateType: maturityDate === null ? 'saron' : 'fixed',
    rateBasisPoints: 110,
    startDate: '2023-01-01',
    maturityDate,
    amountBorrowedMinor: owedMinor,
  });
}

describe('listMortgagesOverview', () => {
  it('reads nothing as zero, with no Loan-to-value', async () => {
    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview).toEqual({
      date: DATE,
      realEstate: [],
      unsecured: [],
      totals: { valueMinor: 0, outstandingBalanceMinor: 0, netDebtMinor: 0, loanToValue: null },
    });
  });

  it('gives each Mortgage its Outstanding balance, Net debt and next Maturity date', async () => {
    const homeId = await seedRealEstate('Home', 100_000_000);
    const mortgage = await createMortgage(t.ctx, { name: 'Home loan', realEstateId: homeId });
    await seedTranche(mortgage.id, 'Fixed 2034', 40_000_000, '2034-01-01');
    await seedTranche(mortgage.id, 'Fixed 2029', 20_000_000, '2029-03-31');
    await seedTranche(mortgage.id, 'SARON', 10_000_000, null);
    const pillar = await seedAccount('Pillar', '3a', 5_000_000);
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.realEstate).toEqual([
      {
        id: homeId,
        name: 'Home',
        valueMinor: 100_000_000,
        valueDate: '2023-01-01',
        isSold: false,
        equityMinor: 30_000_000,
        loanToValue: 0.7,
        mortgages: [
          {
            id: mortgage.id,
            name: 'Home loan',
            tranches: [
              {
                id: expect.any(String),
                name: 'Fixed 2034',
                rateType: 'fixed',
                rateBasisPoints: 110,
                maturityDate: '2034-01-01',
                monthsLeft: 90,
                chfBalanceMinor: -40_000_000,
              },
              expect.objectContaining({ name: 'Fixed 2029', chfBalanceMinor: -20_000_000 }),
              expect.objectContaining({
                name: 'SARON',
                rateType: 'saron',
                maturityDate: null,
                monthsLeft: null,
              }),
            ],
            notInTrancheMinor: 0,
            outstandingBalanceMinor: -70_000_000,
            netDebtMinor: -65_000_000,
            nextMaturity: { trancheName: 'Fixed 2029', maturityDate: '2029-03-31', monthsLeft: 33 },
          },
        ],
      },
    ]);
    expect(overview.totals).toEqual({
      valueMinor: 100_000_000,
      outstandingBalanceMinor: -70_000_000,
      netDebtMinor: -65_000_000,
      loanToValue: 0.7,
    });
  });

  it('skips a Maturity date already passed when finding the next one', async () => {
    const homeId = await seedRealEstate('Home', 100_000_000);
    const mortgage = await createMortgage(t.ctx, { name: 'Home loan', realEstateId: homeId });
    await seedTranche(mortgage.id, 'Matured', 10_000_000, '2026-01-31');
    await seedTranche(mortgage.id, 'Later', 10_000_000, '2031-06-30');

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.realEstate[0]!.mortgages[0]!.nextMaturity).toEqual({
      trancheName: 'Later',
      maturityDate: '2031-06-30',
      monthsLeft: 60,
    });
  });

  it('lists Real Estate and their Mortgages by name, a Mortgage with no Tranche at zero', async () => {
    const flatId = await seedRealEstate('flat', 50_000_000);
    const homeId = await seedRealEstate('Home', 80_000_000);
    await createMortgage(t.ctx, { name: 'b second', realEstateId: homeId });
    await createMortgage(t.ctx, { name: 'A first', realEstateId: homeId });

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.realEstate.map((item) => item.id)).toEqual([flatId, homeId]);
    expect(overview.realEstate[0]!.mortgages).toEqual([]);
    expect(overview.realEstate[0]!.loanToValue).toBe(0);
    expect(overview.realEstate[1]!.mortgages).toMatchObject([
      {
        name: 'A first',
        tranches: [],
        notInTrancheMinor: 0,
        outstandingBalanceMinor: 0,
        nextMaturity: null,
      },
      { name: 'b second' },
    ]);
  });

  it('leaves Loan-to-value out for a Real Estate with no value yet', async () => {
    const homeId = await seedRealEstate('Home', null);
    const mortgage = await createMortgage(t.ctx, { name: 'Home loan', realEstateId: homeId });
    await seedTranche(mortgage.id, 'Fixed', 10_000_000, '2030-01-01');

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.realEstate[0]).toMatchObject({ valueMinor: 0, loanToValue: null });
    expect(overview.totals.loanToValue).toBeNull();
  });

  it('counts a Mortgage naming no Real Estate in the totals, not in Loan-to-value', async () => {
    const homeId = await seedRealEstate('Home', 100_000_000);
    const secured = await createMortgage(t.ctx, { name: 'Secured', realEstateId: homeId });
    await seedTranche(secured.id, 'Secured loan', 50_000_000, '2030-01-01');
    const legacy = await t.ctx.db.query<{ id: string }>(
      `INSERT INTO mortgage (name) VALUES ('Legacy') RETURNING id`,
    );
    await seedTranche(legacy.rows[0]!.id, 'Legacy loan', 20_000_000, '2030-01-01');

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.unsecured).toMatchObject([
      { name: 'Legacy', outstandingBalanceMinor: -20_000_000 },
    ]);
    expect(overview.totals).toEqual({
      valueMinor: 100_000_000,
      outstandingBalanceMinor: -70_000_000,
      netDebtMinor: -70_000_000,
      loanToValue: 0.5,
    });
  });

  it('leaves a figure out when a balance has no FX rate to CHF', async () => {
    const homeId = await seedRealEstate('Home', 100_000_000);
    const mortgage = await createMortgage(t.ctx, { name: 'Home loan', realEstateId: homeId });
    await seedTranche(mortgage.id, 'Euro loan', 10_000_000, '2030-01-01', 'EUR');

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.realEstate[0]).toMatchObject({ equityMinor: null, loanToValue: null });
    expect(overview.realEstate[0]!.mortgages[0]).toMatchObject({
      outstandingBalanceMinor: null,
      netDebtMinor: null,
    });
    expect(overview.totals).toMatchObject({
      outstandingBalanceMinor: null,
      netDebtMinor: null,
      loanToValue: null,
    });
  });

  it('says what of a loan Account no Tranche accounts for', async () => {
    const homeId = await seedRealEstate('Home', 100_000_000);
    const mortgage = await createMortgage(t.ctx, { name: 'Home loan', realEstateId: homeId });
    const loan = await seedAccount('Loan', 'loan', -50_000_000);
    await addTranche(t.ctx, mortgage.id, {
      accountId: loan,
      rateType: 'fixed',
      rateBasisPoints: 110,
      startDate: '2024-01-01',
      maturityDate: '2030-01-01',
      amountBorrowedMinor: 40_000_000,
    });

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.realEstate[0]!.mortgages[0]).toMatchObject({
      outstandingBalanceMinor: -50_000_000,
      notInTrancheMinor: -10_000_000,
      tranches: [{ chfBalanceMinor: -40_000_000 }],
    });
  });

  it('leaves out a Tranche repaid to zero', async () => {
    const homeId = await seedRealEstate('Home', 100_000_000);
    const mortgage = await createMortgage(t.ctx, { name: 'Home loan', realEstateId: homeId });
    const { id } = await seedTranche(mortgage.id, 'Old', 10_000_000, '2027-01-01');
    const old = await t.ctx.db.query<{ accountId: string }>(
      `SELECT account_id AS "accountId" FROM tranche WHERE id = $1`,
      [id],
    );
    await addTranche(t.ctx, mortgage.id, {
      accountId: old.rows[0]!.accountId,
      rateType: 'fixed',
      rateBasisPoints: 90,
      startDate: '2025-01-01',
      maturityDate: '2035-01-01',
      amountBorrowedMinor: null,
      replacesTrancheId: id,
    });

    const overview = await listMortgagesOverview(t.ctx, { date: DATE });

    expect(overview.realEstate[0]!.mortgages[0]!.tranches).toMatchObject([
      { maturityDate: '2035-01-01', chfBalanceMinor: -10_000_000 },
    ]);
  });

  it('rejects a date that is not a date', async () => {
    await expect(listMortgagesOverview(t.ctx, { date: 'today' })).rejects.toThrow(
      'Date must be a date (YYYY-MM-DD)',
    );
  });
});
