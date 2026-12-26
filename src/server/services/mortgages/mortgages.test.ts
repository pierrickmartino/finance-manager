import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { seedEurRates } from '@test/support/fx';
import { createAccount, getAccount, updateAccount, type AccountKind } from '../accounts';
import { listBalanceSnapshots, recordBalanceSnapshot } from '../balance-snapshots';
import { checkCompleteness } from '../completeness';
import { createBank } from '../banks';
import { listHistory } from '../history';
import { createRealEstate } from '../real-estate';
import { createManualTransaction } from '../transactions/manual';
import {
  addTranche,
  updateMortgage,
  createMortgage,
  findMortgageOfTranche,
  getMortgageSummary,
  listMortgages,
  listTrancheCandidates,
  updateTrancheTerms,
  type TrancheInput,
  type TrancheTermsInput,
} from '.';

const t = setupTestDatabase();

interface LoanOptions {
  bank?: string;
  currency?: string;
  kind?: AccountKind;
  /** The Account's own opening balance: by default what its Tranche borrows, on its start. */
  openingBalanceMinor?: number;
  openingDate?: string | null;
}

async function seedLoan(name: string, options: LoanOptions = {}): Promise<string> {
  const bank = await createBank(t.ctx, { name: options.bank ?? `Bank of ${name}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind: options.kind ?? 'loan',
    currency: options.currency ?? 'CHF',
    openingBalanceMinor: options.openingBalanceMinor ?? -50_000_000,
    openingDate: options.openingDate === undefined ? '2024-01-01' : options.openingDate,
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
    amountBorrowedMinor: 50_000_000,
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
    const lake = await createSecuredMortgage(t.ctx, { name: ' Lake house ' });
    const flat = await createSecuredMortgage(t.ctx, { name: 'City flat' });

    expect(lake).toEqual({ id: expect.any(String), name: 'Lake house' });
    expect(await listMortgages(t.ctx)).toEqual([flat, lake]);
  });

  it('renames a Mortgage', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });

    const renamed = await updateMortgage(t.ctx, mortgage.id, { name: 'Chalet' });

    expect(renamed).toEqual({ id: mortgage.id, name: 'Chalet' });
    expect(await listMortgages(t.ctx)).toEqual([renamed]);
  });

  it('rejects a blank name and a name already used, ignoring case', async () => {
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await createMortgage(t.ctx, { name: 'Home', realEstateId: house.id });
    const other = await createMortgage(t.ctx, { name: 'Chalet', realEstateId: house.id });

    await expect(
      createMortgage(t.ctx, { name: '  ', realEstateId: house.id }),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'Mortgage name is required',
    });
    await expect(
      createMortgage(t.ctx, { name: 'home', realEstateId: house.id }),
    ).rejects.toMatchObject({
      code: 'conflict',
      message: 'A Mortgage named "home" already exists',
    });
    await expect(updateMortgage(t.ctx, other.id, { name: 'HOME' })).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('saves its name and Real Estate as one change', async () => {
    const house = await createRealEstate(t.ctx, { name: 'House' });
    const chalet = await createRealEstate(t.ctx, { name: 'Chalet' });
    const mortgage = await createMortgage(t.ctx, { name: 'Home', realEstateId: house.id });

    await updateMortgage(t.ctx, mortgage.id, { name: 'Mountain', realEstateId: chalet.id });

    expect(await getMortgageSummary(t.ctx, mortgage.id, { date: '2025-01-01' })).toMatchObject({
      name: 'Mountain',
      realEstate: { id: chalet.id },
    });
    const [first, second] = await listHistory(t.ctx, { entityType: 'mortgage' });
    expect(first!.batchId).toBe(second!.batchId);
    expect([first!.field, second!.field].sort()).toEqual(['name', 'realEstateId']);
  });

  it('refuses to rename a Mortgage that does not exist', async () => {
    await expect(updateMortgage(t.ctx, 'nope', { name: 'X' })).rejects.toMatchObject({
      code: 'not_found',
      message: 'Mortgage not found',
    });
  });
});

describe("a Mortgage's Real Estate", () => {
  it('names the Real Estate the Mortgage is created on, on its summary', async () => {
    const house = await createRealEstate(t.ctx, { name: 'House' });

    const mortgage = await createMortgage(t.ctx, { name: 'Home', realEstateId: house.id });

    expect(await getMortgageSummary(t.ctx, mortgage.id, { date: '2025-01-01' })).toMatchObject({
      realEstate: { id: house.id, name: 'House' },
    });
  });

  it('refuses to create a Mortgage without a Real Estate, or on one that does not exist', async () => {
    await expect(createMortgage(t.ctx, { name: 'Home', realEstateId: '' })).rejects.toMatchObject({
      code: 'validation',
      message: 'Choose the Real Estate the Mortgage is secured on',
    });
    await expect(
      createMortgage(t.ctx, { name: 'Home', realEstateId: crypto.randomUUID() }),
    ).rejects.toMatchObject({ code: 'not_found', message: 'Real Estate not found' });
    expect(await listMortgages(t.ctx)).toEqual([]);
  });

  it("changes a Mortgage's Real Estate, recording it in History", async () => {
    const house = await createRealEstate(t.ctx, { name: 'House' });
    const chalet = await createRealEstate(t.ctx, { name: 'Chalet' });
    const mortgage = await createMortgage(t.ctx, { name: 'Home', realEstateId: house.id });

    await updateMortgage(t.ctx, mortgage.id, { realEstateId: chalet.id });

    expect(await getMortgageSummary(t.ctx, mortgage.id, { date: '2025-01-01' })).toMatchObject({
      realEstate: { id: chalet.id, name: 'Chalet' },
    });
    const entries = await listHistory(t.ctx, { entityType: 'mortgage' });
    expect(entries[0]).toMatchObject({
      entityId: mortgage.id,
      field: 'realEstateId',
      before: house.id,
      after: chalet.id,
    });
  });

  it('lets several Mortgages name the same Real Estate', async () => {
    const house = await createRealEstate(t.ctx, { name: 'House' });

    const first = await createMortgage(t.ctx, { name: 'First', realEstateId: house.id });
    const second = await createMortgage(t.ctx, { name: 'Second', realEstateId: house.id });

    for (const { id } of [first, second]) {
      expect(await getMortgageSummary(t.ctx, id, { date: '2025-01-01' })).toMatchObject({
        realEstate: { id: house.id },
      });
    }
  });

  it('refuses to change to a Real Estate that does not exist, or on a missing Mortgage', async () => {
    const house = await createRealEstate(t.ctx, { name: 'House' });
    const mortgage = await createMortgage(t.ctx, { name: 'Home', realEstateId: house.id });

    await expect(
      updateMortgage(t.ctx, mortgage.id, { realEstateId: crypto.randomUUID() }),
    ).rejects.toMatchObject({ code: 'not_found', message: 'Real Estate not found' });
    await expect(updateMortgage(t.ctx, 'nope', { realEstateId: house.id })).rejects.toMatchObject({
      code: 'not_found',
      message: 'Mortgage not found',
    });
  });
});

describe('Tranches', () => {
  it('adds a Tranche held in a loan Account, with its terms and amount borrowed', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');

    const added = await addTranche(t.ctx, mortgage.id, fixedTerms(loan));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary).toMatchObject({
      id: mortgage.id,
      name: 'Home',
      date: '2024-06-30',
      tranches: [
        {
          id: added.id,
          name: 'Fixed 10y',
          accountId: loan,
          accountName: 'Fixed 10y',
          bankName: 'Bank of Fixed 10y',
          currency: 'CHF',
          rateType: 'fixed',
          rateBasisPoints: 125,
          startDate: '2024-01-01',
          maturityDate: '2034-01-01',
          amountBorrowedMinor: 50_000_000,
          replacesTrancheId: null,
          balanceMinor: -50_000_000,
        },
      ],
      notInTranche: [],
      outstandingBalanceMinor: -50_000_000,
    });
  });

  it("computes a Tranche's balance on a date from its amount borrowed and repayments to then", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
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
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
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

  it('holds Tranches of at most one Mortgage in a loan Account', async () => {
    const home = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, home.id, fixedTerms(loan));

    await expect(addTranche(t.ctx, chalet.id, fixedTerms(loan))).rejects.toMatchObject({
      code: 'conflict',
      message: 'This Account already holds a Tranche of "Home"',
    });
    await addTranche(t.ctx, home.id, fixedTerms(loan, { startDate: '2024-06-01' }));
    expect((await getMortgageSummary(t.ctx, chalet.id)).tranches).toEqual([]);
    expect((await getMortgageSummary(t.ctx, home.id)).tranches).toHaveLength(2);
  });

  it('refuses an Account that is not a loan, and terms that do not hold together', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const savings = await seedLoan('Savings', { kind: 'savings' });
    const loan = await seedLoan('Fixed 10y');

    await expect(addTranche(t.ctx, mortgage.id, fixedTerms(savings))).rejects.toMatchObject({
      code: 'validation',
      message: 'Only a loan Account can hold a Tranche',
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
      addTranche(t.ctx, mortgage.id, fixedTerms(loan, { amountBorrowedMinor: -50_000_000 })),
    ).rejects.toMatchObject({
      fieldErrors: { amountBorrowedMinor: 'Amount borrowed must be more than zero' },
    });
    await expect(
      addTranche(t.ctx, mortgage.id, fixedTerms(loan, { amountBorrowedMinor: null })),
    ).rejects.toMatchObject({
      fieldErrors: { amountBorrowedMinor: 'Amount borrowed is required' },
    });
    expect((await getMortgageSummary(t.ctx, mortgage.id)).tranches).toEqual([]);
  });

  it("adds a Tranche starting after its Account's first Transactions, leaving the Account as it is", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y', { openingDate: '2020-01-01' });
    await repay(loan, '2021-03-31', 1_000_000);

    await addTranche(t.ctx, mortgage.id, fixedTerms(loan, { startDate: '2023-01-01' }));

    expect(await getAccount(t.ctx, loan)).toMatchObject({
      openingBalanceMinor: -50_000_000,
      openingDate: '2020-01-01',
      balanceMinor: -49_000_000,
    });
  });
});

describe('Editing Tranche terms', () => {
  it("changes a Tranche's rate type, rate, dates and amount borrowed, leaving its Account", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    const tranche = await addTranche(t.ctx, mortgage.id, fixedTerms(loan));

    const terms = await updateTrancheTerms(t.ctx, tranche.id, {
      rateType: 'saron',
      rateBasisPoints: 80,
      startDate: '2024-02-01',
      maturityDate: null,
      amountBorrowedMinor: 40_000_000,
    });

    expect(terms).toEqual({
      id: tranche.id,
      accountId: loan,
      mortgageId: mortgage.id,
      rateType: 'saron',
      rateBasisPoints: 80,
      startDate: '2024-02-01',
      maturityDate: null,
      amountBorrowedMinor: 40_000_000,
      replacesTrancheId: null,
    });
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary.tranches[0]).toMatchObject({ ...terms, balanceMinor: -40_000_000 });
    // The Account still owes what the bank says: the rest is in no Tranche.
    expect(summary.outstandingBalanceMinor).toBe(-50_000_000);
    expect(summary.notInTranche).toMatchObject([{ accountId: loan, balanceMinor: -10_000_000 }]);
  });

  it('refuses terms that do not hold together, as when adding a Tranche', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    const tranche = await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    const edit = (overrides: Partial<TrancheTermsInput>) =>
      updateTrancheTerms(t.ctx, tranche.id, {
        rateType: 'fixed',
        rateBasisPoints: 125,
        startDate: '2024-01-01',
        maturityDate: '2034-01-01',
        amountBorrowedMinor: 50_000_000,
        ...overrides,
      });

    await expect(edit({ maturityDate: null })).rejects.toMatchObject({
      fieldErrors: { maturityDate: 'A fixed Tranche needs a Maturity date' },
    });
    await expect(edit({ maturityDate: '2023-12-31' })).rejects.toMatchObject({
      fieldErrors: { maturityDate: 'The Maturity date must be after the start date' },
    });
    await expect(edit({ rateBasisPoints: -1 })).rejects.toMatchObject({ code: 'validation' });
    await expect(edit({ amountBorrowedMinor: 0 })).rejects.toMatchObject({
      fieldErrors: { amountBorrowedMinor: 'Amount borrowed must be more than zero' },
    });
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary.tranches[0]).toMatchObject({ rateBasisPoints: 125, startDate: '2024-01-01' });
  });

  it('refuses a Tranche that does not exist, such as its loan Account', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan));
    const saron = {
      rateType: 'saron',
      rateBasisPoints: 80,
      startDate: '2024-01-01',
      maturityDate: null,
      amountBorrowedMinor: 50_000_000,
    } as const;

    await expect(updateTrancheTerms(t.ctx, loan, saron)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Tranche not found',
    });
    await expect(updateTrancheTerms(t.ctx, 'not-a-uuid', saron)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('Balance snapshots on a Tranche', () => {
  it('are checks: a Tranche with no Transactions keeps its computed balance', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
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
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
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
    await createSecuredMortgage(t.ctx, { name: 'Home' });
    const carLoan = await seedLoan('Car loan', { openingBalanceMinor: 0, openingDate: null });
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

describe('A snapshot-only loan Account holding a Tranche', () => {
  it('gets its balance computed, its Balance snapshots becoming checks, its opening balance untouched', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y', { openingBalanceMinor: 0, openingDate: null });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan,
      date: '2024-03-31',
      balanceMinor: -48_000_000,
    });
    expect(await getAccount(t.ctx, loan)).toMatchObject({ balanceMinor: -48_000_000 });

    await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, { startDate: '2024-03-31', amountBorrowedMinor: 48_000_000 }),
    );

    expect(await getAccount(t.ctx, loan)).toMatchObject({
      openingBalanceMinor: 0,
      balanceMinor: 0,
      balanceSnapshotDate: null,
    });
    expect(await listBalanceSnapshots(t.ctx, loan)).toMatchObject([
      { date: '2024-03-31', computedMinor: 0, differenceMinor: 48_000_000, isMismatch: true },
    ]);
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary.tranches[0]!.balanceMinor).toBe(-48_000_000);
    expect(summary.notInTranche).toMatchObject([{ accountId: loan, balanceMinor: 48_000_000 }]);
  });

  it('agrees with its snapshots once its opening balance is set through its Account', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y', { openingBalanceMinor: 0, openingDate: null });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan,
      date: '2024-03-31',
      balanceMinor: -48_000_000,
    });
    await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, { startDate: '2024-03-31', amountBorrowedMinor: 48_000_000 }),
    );
    const account = await getAccount(t.ctx, loan);

    await updateAccount(t.ctx, loan, {
      bankId: account.bankId,
      name: account.name,
      kind: 'loan',
      currency: 'CHF',
      openingBalanceMinor: -48_000_000,
      openingDate: '2024-03-31',
    });

    expect(await checkCompleteness(t.ctx, { today: '2024-12-31' })).toEqual([]);
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-12-31' });
    expect(summary).toMatchObject({ outstandingBalanceMinor: -48_000_000, notInTranche: [] });
  });
});

describe('Mortgage summary', () => {
  it('sums the loan Accounts into the Outstanding balance, in CHF at that date', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const chf = await seedLoan('Fixed 10y');
    const eur = await seedLoan('Euro tranche', {
      currency: 'EUR',
      openingBalanceMinor: -10_000_000,
    });
    await addTranche(t.ctx, mortgage.id, fixedTerms(chf));
    await addTranche(t.ctx, mortgage.id, fixedTerms(eur, { amountBorrowedMinor: 10_000_000 }));
    await repay(chf, '2024-03-31', 1_000_000);
    await seedEurRates(t.ctx, [['2024-06-28', '0.95']]);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });

    expect(summary.outstandingBalanceMinor).toBe(-49_000_000 - 9_500_000);
    expect(summary.tranches.map((tranche) => tranche.chfBalanceMinor)).toEqual([
      -49_000_000, -9_500_000,
    ]);
  });

  it('leaves the Outstanding balance unknown when a Tranche has no rate to CHF', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const eur = await seedLoan('Euro tranche', { currency: 'EUR' });
    await addTranche(t.ctx, mortgage.id, fixedTerms(eur));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });

    expect(summary.outstandingBalanceMinor).toBeNull();
    expect(summary.tranches[0]!.chfBalanceMinor).toBeNull();
  });

  it('needs no rate to CHF for a Tranche not yet opened on the date', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const eur = await seedLoan('Euro tranche', { currency: 'EUR' });
    await addTranche(t.ctx, mortgage.id, fixedTerms(eur));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2023-06-30' });

    expect(summary.outstandingBalanceMinor).toBe(0);
  });

  it('is zero for a Mortgage with no Tranches yet', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });

    expect(summary).toMatchObject({ tranches: [], outstandingBalanceMinor: 0 });
  });

  it('gives each Tranche the whole months left until its Maturity date', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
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
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 2y', { openingBalanceMinor: -1_000_000 });
    await addTranche(
      t.ctx,
      mortgage.id,
      fixedTerms(loan, { maturityDate: '2025-01-01', amountBorrowedMinor: 1_000_000 }),
    );
    await repay(loan, '2025-01-01', 1_000_000);

    const closedOn = async (date: string) =>
      (await getMortgageSummary(t.ctx, mortgage.id, { date })).tranches[0]!.isClosed;

    expect(await closedOn('2024-12-31')).toBe(false);
    expect(await closedOn('2025-01-01')).toBe(true);
  });

  it('does not close a Tranche before it starts', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const loan = await seedLoan('Fixed 10y');
    await addTranche(t.ctx, mortgage.id, fixedTerms(loan));

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2023-12-31' });

    expect(summary.tranches[0]).toMatchObject({ balanceMinor: 0, isClosed: false });
  });
});

describe('Finding Tranches', () => {
  it("offers the loan Accounts holding no other Mortgage's Tranche to hold a Tranche", async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const chalet = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const own = await seedLoan('Fixed 10y', { bank: 'UBS' });
    const free = await seedLoan('SARON', { bank: 'Raiffeisen' });
    const taken = await seedLoan('Chalet loan', { bank: 'Cantonal bank' });
    await seedLoan('Savings', { kind: 'savings' });
    await addTranche(t.ctx, mortgage.id, fixedTerms(own));
    await addTranche(t.ctx, chalet.id, fixedTerms(taken));

    expect(await listTrancheCandidates(t.ctx, mortgage.id)).toEqual([
      { id: free, name: 'SARON', bankName: 'Raiffeisen', currency: 'CHF' },
      { id: own, name: 'Fixed 10y', bankName: 'UBS', currency: 'CHF' },
    ]);
  });

  it('finds the Mortgage whose Tranches a loan Account holds, or none', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const tranche = await seedLoan('Fixed 10y');
    const carLoan = await seedLoan('Car loan', { openingBalanceMinor: 0, openingDate: null });
    await addTranche(t.ctx, mortgage.id, fixedTerms(tranche));

    expect(await findMortgageOfTranche(t.ctx, tranche)).toEqual(mortgage);
    expect(await findMortgageOfTranche(t.ctx, carLoan)).toBeNull();
  });

  it('finds nothing for an id that is not one, rather than failing', async () => {
    await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedLoan('SARON');

    expect(await listTrancheCandidates(t.ctx, 'not-an-id')).toEqual([]);
    expect(await findMortgageOfTranche(t.ctx, 'not-an-id')).toBeNull();
  });
});
