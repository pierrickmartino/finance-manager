import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createAccount, getAccount, type AccountKind } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { listBalanceSnapshots, recordBalanceSnapshot } from '../balance-snapshots';
import { checkCompleteness } from '../completeness';
import { createBank } from '../banks';
import { createManualTransaction } from '../transactions/manual';
import {
  addTranche,
  createMortgage,
  findMortgageOfTranche,
  getMortgageSummary,
  listMortgages,
  listTrancheCandidates,
  renameMortgage,
  updateTrancheTerms,
  type TrancheInput,
  type TrancheTermsInput,
} from '.';

const t = setupTestDatabase();

async function seedLoan(
  name: string,
  options: { bank?: string; currency?: string; kind?: AccountKind } = {},
): Promise<string> {
  const bank = await createBank(t.ctx, { name: options.bank ?? `Bank of ${name}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind: options.kind ?? 'loan',
    currency: options.currency ?? 'CHF',
    openingBalanceMinor: 0,
  });
  return account.id;
}

function fixedTerms(accountId: string, overrides: Partial<TrancheInput> = {}): TrancheInput {
  return {
    accountId,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2024-01-01',
    maturityDate: '2034-01-01',
    openingBalanceMinor: -50_000_000,
    ...overrides,
  };
}

async function repay(accountId: string, bookingDate: string, amountMinor: number): Promise<void> {
  await createManualTransaction(t.ctx, {
    accountId,
    bookingDate,
    amountMinor,
    description: 'Principal repayment',
  });
}

describe('Mortgages', () => {
  it('creates several named Mortgages, listed by name', async () => {
    const lake = await createMortgage(t.ctx, { name: ' Lake house ' });
    const flat = await createMortgage(t.ctx, { name: 'City flat' });

    expect(lake).toEqual({ id: expect.any(String), name: 'Lake house' });
    expect(await listMortgages(t.ctx)).toEqual([flat, lake]);
  });

  it('renames a Mortgage', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });

    const renamed = await renameMortgage(t.ctx, mortgage.id, { name: 'Chalet' });

    expect(renamed).toEqual({ id: mortgage.id, name: 'Chalet' });
    expect(await listMortgages(t.ctx)).toEqual([renamed]);
  });

  it('rejects a blank name and a name already used, ignoring case', async () => {
    await createMortgage(t.ctx, { name: 'Home' });
    const other = await createMortgage(t.ctx, { name: 'Chalet' });

    await expect(createMortgage(t.ctx, { name: '  ' })).rejects.toMatchObject({
      code: 'validation',
      message: 'Mortgage name is required',
    });
    await expect(createMortgage(t.ctx, { name: 'home' })).rejects.toMatchObject({
      code: 'conflict',
      message: 'A Mortgage named "home" already exists',
    });
    await expect(renameMortgage(t.ctx, other.id, { name: 'HOME' })).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('refuses to rename a Mortgage that does not exist', async () => {
    await expect(renameMortgage(t.ctx, 'nope', { name: 'X' })).rejects.toMatchObject({
      code: 'not_found',
      message: 'Mortgage not found',
    });
  });
});

describe('Tranches', () => {
  it('adds a loan Account to a Mortgage as a Tranche with its terms and opening balance', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');

    await addTranche(t.ctx, mortgage.id, fixedTerms(loan));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary).toMatchObject({
      id: mortgage.id,
      name: 'Home',
      date: '2024-06-30',
      tranches: [
        {
          accountId: loan,
          accountName: 'Fixed 10y',
          bankName: 'Bank of Fixed 10y',
          currency: 'CHF',
          rateType: 'fixed',
          rateBasisPoints: 125,
          startDate: '2024-01-01',
          maturityDate: '2034-01-01',
          openingBalanceMinor: -50_000_000,
          openingDate: '2024-01-01',
          balanceMinor: -50_000_000,
        },
      ],
    });
  });

  it("computes a Tranche's balance on a date from its opening balance and Transactions to then", async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    await repay(loan, '2024-03-31', 1_000_000);
    await repay(loan, '2024-06-30', 1_000_000);
    await repay(loan, '2024-09-30', 1_000_000);

    const balanceOn = async (date: string) =>
      (await getMortgageSummary(t.ctx, mortgage.id, { date })).tranches[0]!.balanceMinor;

    expect(await balanceOn('2023-12-31')).toBe(0);
    expect(await balanceOn('2024-01-01')).toBe(-50_000_000);
    expect(await balanceOn('2024-06-30')).toBe(-48_000_000);
    expect(await balanceOn('2024-12-31')).toBe(-47_000_000);
  });

  it('accepts Tranches of one Mortgage at different Banks', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const ubs = await seedLoan('Fixed 5y', { bank: 'UBS' });
    const raiffeisen = await seedLoan('SARON', { bank: 'Raiffeisen' });

    await addTranche(t.ctx, mortgage.id, fixedTerms(ubs));
    await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(raiffeisen, { rateType: 'saron', rateBasisPoints: 80, maturityDate: null }),
    );

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(
      summary.tranches.map(({ bankName, rateType, maturityDate }) => [
        bankName,
        rateType,
        maturityDate,
      ]),
    ).toEqual([
      ['UBS', 'fixed', '2034-01-01'],
      ['Raiffeisen', 'saron', null],
    ]);
  });

  it('adds a loan Account to at most one Mortgage', async () => {
    const home = await createMortgage(t.ctx, { name: 'Home' });
    const chalet = await createMortgage(t.ctx, { name: 'Chalet' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, home.id, fixedTerms(loan));

    await expect(addTranche(t.ctx, chalet.id, fixedTerms(loan))).rejects.toMatchObject({
      code: 'conflict',
      message: 'This Account is already a Tranche of "Home"',
    });
    await expect(addTranche(t.ctx, home.id, fixedTerms(loan))).rejects.toMatchObject({
      code: 'conflict',
    });
    expect((await getMortgageSummary(t.ctx, chalet.id)).tranches).toEqual([]);
  });

  it('refuses an Account that is not a loan, and terms that do not hold together', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const savings = await seedLoan('Savings', { kind: 'savings' });
    const loan = await seedLoan('Fixed 10y');

    await expect(addTranche(t.ctx, mortgage.id, fixedTerms(savings))).rejects.toMatchObject({
      code: 'validation',
      message: 'Only a loan Account can be a Tranche',
    });
    await expect(
      addTranche(t.ctx, mortgage.id, fixedTerms(loan, { maturityDate: null })),
    ).rejects.toMatchObject({
      fieldErrors: { maturityDate: 'A fixed Tranche needs a Maturity date' },
    });
    await expect(
      addTranche(t.ctx, mortgage.id, fixedTerms(loan, { maturityDate: '2023-12-31' })),
    ).rejects.toMatchObject({
      fieldErrors: { maturityDate: 'The Maturity date must be after the start date' },
    });
    await expect(
      addTranche(t.ctx, mortgage.id, fixedTerms(loan, { openingBalanceMinor: 50_000_000 })),
    ).rejects.toMatchObject({ code: 'validation' });
    expect((await getMortgageSummary(t.ctx, mortgage.id)).tranches).toEqual([]);
  });

  it('opens a Tranche on a later date when it began before the history kept here', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, {
        startDate: '2015-01-01',
        maturityDate: '2025-01-01',
        openingDate: '2024-01-01',
      }),
    );
    await repay(loan, '2024-03-31', 1_000_000);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches[0]).toMatchObject({
      startDate: '2015-01-01',
      openingDate: '2024-01-01',
      balanceMinor: -49_000_000,
    });
  });
});

describe('Editing Tranche terms', () => {
  it("changes a Tranche's rate type, rate, start and Maturity dates, keeping its balance", async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan, { openingDate: '2024-02-01' }));

    const terms = await updateTrancheTerms(t.ctx, loan, {
      rateType: 'saron',
      rateBasisPoints: 80,
      startDate: '2024-02-01',
      maturityDate: null,
    });

    expect(terms).toEqual({
      accountId: loan,
      mortgageId: mortgage.id,
      rateType: 'saron',
      rateBasisPoints: 80,
      startDate: '2024-02-01',
      maturityDate: null,
    });
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary.tranches[0]).toMatchObject({ ...terms, balanceMinor: -50_000_000 });
  });

  it('refuses terms that do not hold together, as when adding a Tranche', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    const edit = (overrides: Partial<TrancheTermsInput>) =>
      updateTrancheTerms(t.ctx, loan, {
        rateType: 'fixed',
        rateBasisPoints: 125,
        startDate: '2024-01-01',
        maturityDate: '2034-01-01',
        ...overrides,
      });

    await expect(edit({ maturityDate: null })).rejects.toMatchObject({
      fieldErrors: { maturityDate: 'A fixed Tranche needs a Maturity date' },
    });
    await expect(edit({ maturityDate: '2023-12-31' })).rejects.toMatchObject({
      fieldErrors: { maturityDate: 'The Maturity date must be after the start date' },
    });
    await expect(edit({ rateBasisPoints: -1 })).rejects.toMatchObject({ code: 'validation' });
    await expect(edit({ startDate: '2024-01-02' })).rejects.toMatchObject({
      fieldErrors: { startDate: 'The start date must not be after the opening date (2024-01-01)' },
    });
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary.tranches[0]).toMatchObject({ rateBasisPoints: 125, startDate: '2024-01-01' });
  });

  it('refuses an Account that is not a Tranche', async () => {
    const loan = await seedLoan('Fixed 10y');

    await expect(
      updateTrancheTerms(t.ctx, loan, {
        rateType: 'saron',
        rateBasisPoints: 80,
        startDate: '2024-01-01',
        maturityDate: null,
      }),
    ).rejects.toMatchObject({ code: 'not_found', message: 'Tranche not found' });
    await expect(
      updateTrancheTerms(t.ctx, 'not-a-uuid', {
        rateType: 'saron',
        rateBasisPoints: 80,
        startDate: '2024-01-01',
        maturityDate: null,
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('Balance snapshots on a Tranche', () => {
  it('are checks: a Tranche with no Transactions keeps its computed balance', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan,
      date: '2024-06-30',
      balanceMinor: -49_000_000,
    });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches[0]!.balanceMinor).toBe(-50_000_000);
    expect(await getAccount(t.ctx, loan)).toMatchObject({
      balanceMinor: -50_000_000,
      balanceSnapshotDate: null,
    });
    expect(await listBalanceSnapshots(t.ctx, loan)).toMatchObject([
      {
        date: '2024-06-30',
        computedMinor: -50_000_000,
        differenceMinor: -1_000_000,
        isMismatch: true,
      },
    ]);
    const entries = await checkCompleteness(t.ctx, { today: '2024-12-31' });
    expect(entries).toMatchObject([
      {
        account: { id: loan },
        problems: [{ kind: 'mismatch', differenceMinor: -1_000_000, statementDate: '2024-06-30' }],
      },
    ]);
  });

  it('agreeing with the computed balance raise no mismatch', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    await repay(loan, '2024-03-31', 1_000_000);
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan,
      date: '2024-06-30',
      balanceMinor: -49_000_000,
    });

    expect(await checkCompleteness(t.ctx, { today: '2024-12-31' })).toEqual([]);
  });

  it('still set the balance of a loan Account outside any Mortgage', async () => {
    await createMortgage(t.ctx, { name: 'Home' });
    const carLoan = await seedLoan('Car loan');
    await recordBalanceSnapshot(t.ctx, {
      accountId: carLoan,
      date: '2024-06-30',
      balanceMinor: -1_200_000,
    });

    expect(await getAccount(t.ctx, carLoan)).toMatchObject({
      balanceMinor: -1_200_000,
      balanceSnapshotDate: '2024-06-30',
    });
    expect(await listBalanceSnapshots(t.ctx, carLoan)).toMatchObject([
      { date: '2024-06-30', computedMinor: null, isMismatch: false },
    ]);
    expect(await checkCompleteness(t.ctx, { today: '2024-12-31' })).toEqual([]);
  });
});

describe('Converting a snapshot-only loan', () => {
  async function snapshot(accountId: string, date: string, balanceMinor: number): Promise<void> {
    await recordBalanceSnapshot(t.ctx, { accountId, date, balanceMinor });
  }

  async function balancesOn(accountId: string, dates: string[]): Promise<number[]> {
    const balances = await Promise.all(dates.map((date) => listAccountBalances(t.ctx, { date })));
    return balances.map((onDate) => onDate.find((b) => b.account.id === accountId)!.balanceMinor);
  }

  function convertedTerms(accountId: string): TrancheInput {
    return { ...fixedTerms(accountId), openingBalanceMinor: null };
  }

  it('opens the Tranche at its only Balance snapshot', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await snapshot(loan, '2024-03-31', -48_000_000);
    const before = await balancesOn(loan, ['2024-03-31', '2024-12-31']);

    await addTranche(t.ctx, mortgage.id, convertedTerms(loan));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches[0]).toMatchObject({
      openingBalanceMinor: -48_000_000,
      openingDate: '2024-03-31',
      balanceMinor: -48_000_000,
    });
    expect(await balancesOn(loan, ['2024-03-31', '2024-12-31'])).toEqual(before);
    expect(await listBalanceSnapshots(t.ctx, loan)).toMatchObject([
      { date: '2024-03-31', computedMinor: -48_000_000, isMismatch: false },
    ]);
    expect(await checkCompleteness(t.ctx, { today: '2024-12-31' })).toEqual([]);
  });

  it('opens the Tranche at its earliest snapshot and checks the later ones', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await snapshot(loan, '2024-06-30', -47_000_000);
    await snapshot(loan, '2024-03-31', -48_000_000);
    await snapshot(loan, '2024-09-30', -46_000_000);

    await addTranche(t.ctx, mortgage.id, convertedTerms(loan));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches[0]).toMatchObject({
      openingBalanceMinor: -48_000_000,
      openingDate: '2024-03-31',
      balanceMinor: -48_000_000,
    });
    expect(await listBalanceSnapshots(t.ctx, loan)).toMatchObject([
      { date: '2024-09-30', computedMinor: -48_000_000, differenceMinor: -2_000_000 },
      { date: '2024-06-30', computedMinor: -48_000_000, differenceMinor: -1_000_000 },
      { date: '2024-03-31', computedMinor: -48_000_000, isMismatch: false },
    ]);
    expect(await checkCompleteness(t.ctx, { today: '2024-12-31' })).toMatchObject([
      {
        account: { id: loan },
        problems: [{ kind: 'mismatch', differenceMinor: -2_000_000, statementDate: '2024-09-30' }],
      },
    ]);
  });

  it('keeps its Net worth on every snapshot date once the repayments are recorded', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    const dates = ['2024-03-31', '2024-06-30', '2024-09-30'];
    await snapshot(loan, '2024-03-31', -48_000_000);
    await snapshot(loan, '2024-06-30', -47_000_000);
    await snapshot(loan, '2024-09-30', -46_000_000);
    const before = await balancesOn(loan, dates);

    await addTranche(t.ctx, mortgage.id, convertedTerms(loan));
    await repay(loan, '2024-06-15', 1_000_000);
    await repay(loan, '2024-09-15', 1_000_000);

    expect(before).toEqual([-48_000_000, -47_000_000, -46_000_000]);
    expect(await balancesOn(loan, dates)).toEqual(before);
    expect(await checkCompleteness(t.ctx, { today: '2024-12-31' })).toEqual([]);
  });

  it('refuses an opening balance given beside the snapshots, or snapshots before the start', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await snapshot(loan, '2024-03-31', -48_000_000);

    await expect(addTranche(t.ctx, mortgage.id, fixedTerms(loan))).rejects.toThrow(
      /earliest Balance snapshot \(2024-03-31\) is its opening balance/,
    );
    await expect(
      addTranche(t.ctx, mortgage.id, { ...convertedTerms(loan), startDate: '2024-04-01' }),
    ).rejects.toThrow(/must not be after this loan's earliest Balance snapshot \(2024-03-31\)/);
    expect(await findMortgageOfTranche(t.ctx, loan)).toBeNull();

    const repaid = await seedLoan('Repaid');
    await snapshot(repaid, '2024-03-31', 0);
    await expect(addTranche(t.ctx, mortgage.id, convertedTerms(repaid))).rejects.toThrow(
      /earliest Balance snapshot \(2024-03-31\) must be negative/,
    );
  });

  it('needs an opening balance for a loan with no Balance snapshot', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');

    await expect(addTranche(t.ctx, mortgage.id, convertedTerms(loan))).rejects.toThrow(
      'Opening balance is required',
    );
  });
});

describe('Mortgage summary', () => {
  it('sums the Tranches into the Outstanding balance, in CHF at that date', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const chf = await seedLoan('Fixed 10y');
    const eur = await seedLoan('Euro tranche', { currency: 'EUR' });
    await addTranche(t.ctx, mortgage.id, fixedTerms(chf));
    await addTranche(t.ctx, mortgage.id, fixedTerms(eur, { openingBalanceMinor: -10_000_000 }));
    await repay(chf, '2024-03-31', 1_000_000);
    await seedEurRates(t.ctx, [['2024-06-28', '0.95']]);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });

    expect(summary.outstandingBalanceMinor).toBe(-49_000_000 - 9_500_000);
    expect(summary.tranches.map((tranche) => tranche.chfBalanceMinor)).toEqual([
      -49_000_000, -9_500_000,
    ]);
  });

  it('leaves the Outstanding balance unknown when a Tranche has no rate to CHF', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const eur = await seedLoan('Euro tranche', { currency: 'EUR' });
    await addTranche(t.ctx, mortgage.id, fixedTerms(eur));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });

    expect(summary.outstandingBalanceMinor).toBeNull();
    expect(summary.tranches[0]!.chfBalanceMinor).toBeNull();
  });

  it('needs no rate to CHF for a Tranche not yet opened on the date', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const eur = await seedLoan('Euro tranche', { currency: 'EUR' });
    await addTranche(t.ctx, mortgage.id, fixedTerms(eur));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2023-06-30' });

    expect(summary.outstandingBalanceMinor).toBe(0);
  });

  it('is zero for a Mortgage with no Tranches yet', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });

    expect(summary).toMatchObject({ tranches: [], outstandingBalanceMinor: 0 });
  });

  it('gives each Tranche the whole months left until its Maturity date', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const fixed = await seedLoan('Fixed 10y');
    const saron = await seedLoan('SARON');
    const due = await seedLoan('Fixed 2y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(fixed));
    await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(saron, { rateType: 'saron', maturityDate: null }),
    );
    await addTranche(t.ctx, mortgage.id, fixedTerms(due, { maturityDate: '2024-06-01' }));

    const monthsLeftOn = async (date: string) =>
      (await getMortgageSummary(t.ctx, mortgage.id, { date })).tranches.map(
        (tranche) => tranche.monthsLeft,
      );

    expect(await monthsLeftOn('2024-01-01')).toEqual([120, null, 5]);
    expect(await monthsLeftOn('2024-05-02')).toEqual([115, null, 0]);
    expect(await monthsLeftOn('2024-06-30')).toEqual([114, null, 0]);
  });

  it('shows a Tranche repaid to zero as closed, once it was owed', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 2y');
    await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, { maturityDate: '2025-01-01', openingBalanceMinor: -1_000_000 }),
    );
    await repay(loan, '2025-01-01', 1_000_000);

    const closedOn = async (date: string) =>
      (await getMortgageSummary(t.ctx, mortgage.id, { date })).tranches[0]!.isClosed;

    expect(await closedOn('2024-12-31')).toBe(false);
    expect(await closedOn('2025-01-01')).toBe(true);
  });

  it('does not close a Tranche at zero that never owed anything', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Refinancing tranche');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan, { openingBalanceMinor: 0 }));
    // A refund booked, then taken back: the balance moved, but never into debt.
    await repay(loan, '2024-02-01', 50_000);
    await repay(loan, '2024-02-15', -50_000);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-03-31' });

    expect(summary.tranches[0]).toMatchObject({ balanceMinor: 0, isClosed: false });
  });

  it('closes a Tranche that borrowed by its Transactions once they bring it back to zero', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Refinancing tranche');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan, { openingBalanceMinor: 0 }));
    await repay(loan, '2024-02-01', -1_000_000);
    await repay(loan, '2024-06-01', 1_000_000);

    const closedOn = async (date: string) =>
      (await getMortgageSummary(t.ctx, mortgage.id, { date })).tranches[0]!.isClosed;

    expect(await closedOn('2024-01-31')).toBe(false);
    expect(await closedOn('2024-03-31')).toBe(false);
    expect(await closedOn('2024-06-30')).toBe(true);
  });
});

describe('Finding Tranches', () => {
  it('offers the loan Accounts not yet in a Mortgage as Tranches', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const taken = await seedLoan('Fixed 10y', { bank: 'UBS' });
    const free = await seedLoan('SARON', { bank: 'Raiffeisen' });
    await seedLoan('Savings', { kind: 'savings' });
    await addTranche(t.ctx, mortgage.id, fixedTerms(taken));

    expect(await listTrancheCandidates(t.ctx)).toEqual([
      { id: free, name: 'SARON', bankName: 'Raiffeisen', currency: 'CHF' },
    ]);
  });

  it('finds the Mortgage a loan Account is a Tranche of, or none', async () => {
    const mortgage = await createMortgage(t.ctx, { name: 'Home' });
    const tranche = await seedLoan('Fixed 10y');
    const carLoan = await seedLoan('Car loan');
    await addTranche(t.ctx, mortgage.id, fixedTerms(tranche));

    expect(await findMortgageOfTranche(t.ctx, tranche)).toEqual(mortgage);
    expect(await findMortgageOfTranche(t.ctx, carLoan)).toBeNull();
  });
});
