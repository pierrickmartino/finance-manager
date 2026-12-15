import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { createBank } from '../banks';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createManualTransaction } from '../transactions/manual';
import { linkTransfer, transactionSide } from '../transfers';
import { seedEurRates } from '@test/support/fx';
import {
  addTranche,
  getMortgageSummary,
  listMortgageDrill,
  listPledgeCandidates,
  pledgeAccount,
  readMortgageOverPeriod,
  unpledgeAccount,
} from '.';

/** Pledged 3a Accounts (spec #445, #451): Net debt, and Net worth left as it is. */

const t = setupTestDatabase();

type Kind = 'current' | 'loan' | '3a' | 'savings';

async function seedAccount(
  name: string,
  kind: Kind,
  {
    currency = 'CHF',
    openingBalanceMinor = 0,
  }: { currency?: string; openingBalanceMinor?: number } = {},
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

/** A loan Account holding one Tranche, which borrowed what the Account opened at. */
async function seedTranche(mortgageId: string, name: string) {
  const loan = await seedAccount(name, 'loan', { openingBalanceMinor: -50_000_000 });
  return addTranche(t.ctx, mortgageId, {
    accountId: loan,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2023-01-01',
    maturityDate: '2034-01-01',
    amountBorrowedMinor: 50_000_000,
  });
}

async function manual(accountId: string, bookingDate: string, amountMinor: number) {
  const transaction = await createManualTransaction(t.ctx, {
    accountId,
    bookingDate,
    amountMinor,
    description: 'Movement',
  });
  return transaction.id;
}

/** Money moved from one Account to another by a Transfer; the receiving side's id. */
async function move(
  from: string,
  to: string,
  bookingDate: string,
  amountMinor: number,
): Promise<string> {
  const debit = await manual(from, bookingDate, -amountMinor);
  const credit = await manual(to, bookingDate, amountMinor);
  await linkTransfer(t.ctx, { sides: [transactionSide(debit), transactionSide(credit)] });
  return credit;
}

const YEAR_TO_DATE = { preset: 'year-to-date', today: '2024-06-30' } as const;

async function netWorthOn(date: string): Promise<number> {
  const balances = await listAccountBalances(t.ctx, { date });
  return balances.reduce((sum, balance) => sum + (balance.chf?.amountMinor ?? 0), 0);
}

describe('Net debt', () => {
  it('equals the Outstanding balance when no 3a is pledged', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedTranche(mortgage.id, 'Fixed 10y');

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-01-31' });

    expect(summary.pledged).toEqual([]);
    expect(summary.netDebtMinor).toBe(-50_000_000);
  });

  it('adds the balance of a CHF Pledged 3a to the Outstanding balance', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedTranche(mortgage.id, 'Fixed 10y');
    const pillar = await seedAccount('Pillar 3a', '3a', { openingBalanceMinor: 3_000_000 });
    await createManualTransaction(t.ctx, {
      accountId: pillar,
      bookingDate: '2024-01-10',
      amountMinor: 700_000,
      description: 'Yearly 3a payment',
    });

    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-01-31' });

    expect(summary.pledged).toEqual([
      expect.objectContaining({
        accountId: pillar,
        accountName: 'Pillar 3a',
        bankName: 'Bank of Pillar 3a',
        currency: 'CHF',
        balanceMinor: 3_700_000,
        chfBalanceMinor: 3_700_000,
      }),
    ]);
    expect(summary.outstandingBalanceMinor).toBe(-50_000_000);
    expect(summary.netDebtMinor).toBe(-46_300_000);
  });

  it('converts a non-CHF Pledged 3a at the rate of the date', async () => {
    await seedEurRates(t.ctx, [
      ['2024-01-02', '0.95'],
      ['2024-02-01', '0.90'],
    ]);
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedTranche(mortgage.id, 'Fixed 10y');
    const pillar = await seedAccount('Euro 3a', '3a', {
      currency: 'EUR',
      openingBalanceMinor: 2_000_000,
    });
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });

    const january = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-01-31' });
    const february = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-02-29' });

    expect(january.pledged[0]).toMatchObject({
      balanceMinor: 2_000_000,
      chfBalanceMinor: 1_900_000,
    });
    expect(january.netDebtMinor).toBe(-48_100_000);
    expect(february.netDebtMinor).toBe(-48_200_000);
  });

  it('is unknown while a Pledged 3a has no rate to CHF on the date', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedTranche(mortgage.id, 'Fixed 10y');
    const pillar = await seedAccount('Euro 3a', '3a', {
      currency: 'EUR',
      openingBalanceMinor: 2_000_000,
    });
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-01-31' });

    expect(summary.pledged[0]!.chfBalanceMinor).toBeNull();
    expect(summary.outstandingBalanceMinor).toBe(-50_000_000);
    expect(summary.netDebtMinor).toBeNull();
  });
});

describe('Pledging a 3a', () => {
  it('leaves Net worth unchanged', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedTranche(mortgage.id, 'Fixed 10y');
    const pillar = await seedAccount('Pillar 3a', '3a', { openingBalanceMinor: 3_000_000 });
    const before = await netWorthOn('2024-01-31');

    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });

    expect(await netWorthOn('2024-01-31')).toBe(before);
  });

  it('pledges a 3a to at most one Mortgage', async () => {
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const pillar = await seedAccount('Pillar 3a', '3a');
    await pledgeAccount(t.ctx, home.id, { accountId: pillar });

    await expect(pledgeAccount(t.ctx, chalet.id, { accountId: pillar })).rejects.toThrow(
      'This 3a is already pledged to "Home"',
    );
    await expect(pledgeAccount(t.ctx, home.id, { accountId: pillar })).rejects.toThrow(
      'already pledged',
    );
    expect((await getMortgageSummary(t.ctx, chalet.id)).pledged).toEqual([]);
  });

  it('refuses an Account that is not a 3a', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const savings = await seedAccount('Savings', 'savings');

    await expect(pledgeAccount(t.ctx, mortgage.id, { accountId: savings })).rejects.toThrow(
      'Only a 3a Account can be pledged',
    );
  });

  it('refuses an unknown Mortgage or Account', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const pillar = await seedAccount('Pillar 3a', '3a');

    await expect(
      pledgeAccount(t.ctx, '00000000-0000-4000-8000-000000000000', { accountId: pillar }),
    ).rejects.toThrow('Mortgage not found');
    await expect(pledgeAccount(t.ctx, mortgage.id, { accountId: 'nope' })).rejects.toThrow(
      'Account not found',
    );
  });

  it('offers only the active 3a Accounts not pledged yet', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const pledged = await seedAccount('Pledged 3a', '3a');
    const free = await seedAccount('Free 3a', '3a');
    await seedAccount('Savings', 'savings');
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pledged });

    const candidates = await listPledgeCandidates(t.ctx);

    expect(candidates.map((candidate) => candidate.id)).toEqual([free]);
  });
});

describe('Unpledging a 3a', () => {
  it('takes its balance out of Net debt and frees it for another Mortgage', async () => {
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    await seedTranche(home.id, 'Fixed 10y');
    const pillar = await seedAccount('Pillar 3a', '3a', { openingBalanceMinor: 3_000_000 });
    await pledgeAccount(t.ctx, home.id, { accountId: pillar });

    await unpledgeAccount(t.ctx, pillar);

    const summary = await getMortgageSummary(t.ctx, home.id, { date: '2024-01-31' });
    expect(summary.pledged).toEqual([]);
    expect(summary.netDebtMinor).toBe(-50_000_000);
    await expect(pledgeAccount(t.ctx, chalet.id, { accountId: pillar })).resolves.toEqual({
      accountId: pillar,
      mortgageId: chalet.id,
    });
  });

  it('refuses a 3a that is not pledged', async () => {
    const pillar = await seedAccount('Pillar 3a', '3a');

    await expect(unpledgeAccount(t.ctx, pillar)).rejects.toThrow('Pledge not found');
    await expect(unpledgeAccount(t.ctx, 'nope')).rejects.toThrow('Pledge not found');
  });
});

describe('Indirect amortisation', () => {
  it('counts the money moved into a Pledged 3a in the Period, Transfer or not', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current', { openingBalanceMinor: 10_000_000 });
    await seedTranche(mortgage.id, 'Fixed 10y');
    const pillar = await seedAccount('Pillar 3a', '3a');
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });
    await move(current, pillar, '2023-12-20', 9_999);
    const transfer = await move(current, pillar, '2024-01-15', 700_000);
    const incoming = await manual(pillar, '2024-03-31', 50_000);
    await manual(pillar, '2024-04-30', -20_000);

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, YEAR_TO_DATE);

    expect(period.indirectAmortisation).toEqual({
      chfAmountMinor: 750_000,
      transactionIds: [incoming, transfer],
    });
    expect(period.pledged).toEqual([
      expect.objectContaining({
        accountId: pillar,
        accountName: 'Pillar 3a',
        indirectAmortisation: {
          amountMinor: 750_000,
          chfAmountMinor: 750_000,
          transactionIds: [incoming, transfer],
        },
      }),
    ]);
  });

  it('excludes growth inside a Pledged 3a', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const pillar = await seedAccount('Pillar 3a', '3a', { openingBalanceMinor: 3_000_000 });
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });
    await recordBalanceSnapshot(t.ctx, {
      accountId: pillar,
      date: '2024-03-31',
      balanceMinor: 3_200_000,
    });

    const [period, summary] = await Promise.all([
      readMortgageOverPeriod(t.ctx, mortgage.id, YEAR_TO_DATE),
      getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' }),
    ]);

    expect(summary.netDebtMinor).toBe(3_200_000);
    expect(period.indirectAmortisation).toEqual({ chfAmountMinor: 0, transactionIds: [] });
  });

  it('does not count money moved between two Pledged 3a of the Mortgage', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const first = await seedAccount('First 3a', '3a', { openingBalanceMinor: 1_000_000 });
    const second = await seedAccount('Second 3a', '3a');
    await pledgeAccount(t.ctx, mortgage.id, { accountId: first });
    await pledgeAccount(t.ctx, mortgage.id, { accountId: second });
    await move(first, second, '2024-02-01', 400_000);

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, YEAR_TO_DATE);

    expect(period.indirectAmortisation.chfAmountMinor).toBe(0);
  });

  it('converts a non-CHF Pledged 3a at each booking date, unknown without a rate', async () => {
    await seedEurRates(t.ctx, [
      ['2024-01-02', '0.95'],
      ['2024-03-01', '0.90'],
    ]);
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const pillar = await seedAccount('Euro 3a', '3a', { currency: 'EUR' });
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });
    await manual(pillar, '2024-02-15', 100_000);
    await manual(pillar, '2024-03-15', 200_000);

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, YEAR_TO_DATE);
    await manual(pillar, '2023-12-15', 300_000);
    const allTime = await readMortgageOverPeriod(t.ctx, mortgage.id, {
      ...YEAR_TO_DATE,
      preset: 'all-time',
    });

    expect(period.pledged[0]!.indirectAmortisation).toMatchObject({
      amountMinor: 300_000,
      chfAmountMinor: 275_000,
    });
    expect(period.indirectAmortisation.chfAmountMinor).toBe(275_000);
    expect(allTime.indirectAmortisation.chfAmountMinor).toBeNull();
  });

  it('is shown apart from the Principal repayments, each with its Drill-down', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const current = await seedAccount('Current', 'current', { openingBalanceMinor: 10_000_000 });
    const tranche = await seedTranche(mortgage.id, 'Fixed 10y');
    const pillar = await seedAccount('Pillar 3a', '3a');
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });
    const repayment = await move(current, tranche.accountId, '2024-02-28', 1_000_000);
    const payment = await move(current, pillar, '2024-03-15', 700_000);

    const period = await readMortgageOverPeriod(t.ctx, mortgage.id, YEAR_TO_DATE);
    const direct = await listMortgageDrill(t.ctx, mortgage.id, {
      ...YEAR_TO_DATE,
      figure: 'principalRepayments',
    });
    const indirect = await listMortgageDrill(t.ctx, mortgage.id, {
      ...YEAR_TO_DATE,
      figure: 'indirectAmortisation',
    });
    const ofPledged = await listMortgageDrill(t.ctx, mortgage.id, {
      ...YEAR_TO_DATE,
      figure: 'indirectAmortisation',
      pledgedId: pillar,
    });

    expect(period.principalRepayments.chfAmountMinor).toBe(1_000_000);
    expect(period.indirectAmortisation.chfAmountMinor).toBe(700_000);
    expect(direct.transactions.map((transaction) => transaction.id)).toEqual([repayment]);
    expect(indirect).toMatchObject({ tranche: null, pledged: null, chfAmountMinor: 700_000 });
    expect(indirect.transactions.map((transaction) => transaction.id)).toEqual([payment]);
    expect(ofPledged).toMatchObject({
      pledged: { accountId: pillar, accountName: 'Pillar 3a' },
      chfAmountMinor: 700_000,
    });
  });

  it("refuses a Drill-down of a figure its Tranche or 3a doesn't have", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const tranche = await seedTranche(mortgage.id, 'Fixed 10y');
    const pillar = await seedAccount('Pillar 3a', '3a');
    await pledgeAccount(t.ctx, mortgage.id, { accountId: pillar });
    const unpledged = await seedAccount('Free 3a', '3a');
    const drill = (
      input: { trancheId?: string; pledgedId?: string },
      figure: 'indirectAmortisation' | 'principalRepayments',
    ) => listMortgageDrill(t.ctx, mortgage.id, { ...YEAR_TO_DATE, figure, ...input });

    await expect(drill({ trancheId: tranche.id }, 'indirectAmortisation')).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(drill({ pledgedId: pillar }, 'principalRepayments')).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(drill({ pledgedId: unpledged }, 'indirectAmortisation')).rejects.toMatchObject({
      code: 'not_found',
      message: 'Pledged 3a not found',
    });
  });
});
