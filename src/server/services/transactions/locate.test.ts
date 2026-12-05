import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions, type SeedTransaction } from '@test/support/transactions';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { NotFoundError } from '../errors';
import { editClassification } from './classification';
import { locateInLedger, locateTransaction } from '.';

const t = setupTestDatabase();

async function account(name = 'Current') {
  const bank = await createBank(t.ctx, { name: `Bank ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
  });
}

async function seed(rows: SeedTransaction[], into?: { id: string; currency: string }) {
  return seedTransactions(t.ctx.db, into ?? (await account()), rows);
}

/** One Transaction per day of October 2025, from the 1st; the list shows them newest first. */
function days(count: number): SeedTransaction[] {
  return Array.from({ length: count }, (_, i) => ({
    bookingDate: `2025-10-${String(i + 1).padStart(2, '0')}`,
    amountMinor: -(i + 1) * 100,
    rawDescription: `DAY ${i + 1}`,
  }));
}

async function groceries() {
  const group = await createCategoryGroup(t.ctx, { name: 'Food', type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name: 'Groceries' });
}

describe('locateTransaction', () => {
  it('gives the position, total and neighbours in the unfiltered list, newest first', async () => {
    const [oct1, oct2, oct3] = await seed(days(3));

    const place = await locateTransaction(t.ctx, {}, oct2!);

    expect(place).toEqual({
      matches: true,
      position: 2,
      total: 3,
      previousId: oct3,
      nextId: oct1,
      page: 1,
      pageSize: 50,
      previousPage: 1,
      nextPage: 1,
    });
  });

  it('has no previous on the first Transaction and no next on the last', async () => {
    const [oct1, oct2, oct3] = await seed(days(3));

    const first = await locateTransaction(t.ctx, {}, oct3!);
    const last = await locateTransaction(t.ctx, {}, oct1!);

    expect([first.position, first.previousId, first.nextId]).toEqual([1, null, oct2]);
    expect([last.position, last.previousId, last.nextId]).toEqual([3, oct2, null]);
  });

  it('orders Transactions on one booking date by entry order, the latest entered first', async () => {
    const [a, b, c] = await seed([
      { bookingDate: '2025-10-05', amountMinor: -100 },
      { bookingDate: '2025-10-05', amountMinor: -200 },
      { bookingDate: '2025-10-05', amountMinor: -300 },
    ]);

    const place = await locateTransaction(t.ctx, {}, b!);

    expect(place).toMatchObject({ position: 2, previousId: c, nextId: a });
  });

  it('steps among the Transactions matching the filter only', async () => {
    const category = await groceries();
    const [oct1, oct2, oct3, oct4] = await seed(days(4));
    await editClassification(t.ctx, oct2!, { categoryId: category.id });

    const place = await locateTransaction(t.ctx, { unclassified: true }, oct3!);

    expect(place).toEqual({
      matches: true,
      position: 2,
      total: 3,
      previousId: oct4,
      nextId: oct1,
      page: 1,
      pageSize: 50,
      previousPage: 1,
      nextPage: 1,
    });
  });

  it('gives the neighbours of a Transaction that stopped matching, without a position', async () => {
    const category = await groceries();
    const [oct1, oct2, oct3] = await seed(days(3));
    const before = await locateTransaction(t.ctx, { unclassified: true }, oct2!);
    await editClassification(t.ctx, oct2!, { categoryId: category.id });

    const place = await locateTransaction(t.ctx, { unclassified: true }, oct2!);

    expect(before).toMatchObject({ matches: true, position: 2, total: 3 });
    expect(place).toEqual({
      matches: false,
      position: null,
      total: 2,
      previousId: oct3,
      nextId: oct1,
      page: 1,
      pageSize: 50,
      previousPage: 1,
      nextPage: 1,
    });
  });

  it('places a Transaction from another Account by its booking date among the filtered ones', async () => {
    const current = await account('Current');
    const savings = await account('Savings');
    const [, oct2, oct3] = await seed(days(3), current);
    // Entered after Current's Oct 2, so it comes before it in the list's order.
    const [other] = await seed([{ bookingDate: '2025-10-02', amountMinor: 500 }], savings);

    const place = await locateTransaction(t.ctx, { accountId: current.id }, other!);

    expect(place).toMatchObject({
      matches: false,
      position: null,
      total: 3,
      previousId: oct3,
      nextId: oct2,
    });
  });

  it('combines the filters: Account, Unclassified and a date range', async () => {
    const category = await groceries();
    const current = await account('Current');
    const savings = await account('Savings');
    const ids = await seed(days(6), current);
    await seed(days(6), savings);
    await editClassification(t.ctx, ids[3]!, { categoryId: category.id });

    // Oct 2..5 on Current, Unclassified: Oct 5, 3, 2 (Oct 4 is classified).
    const place = await locateTransaction(
      t.ctx,
      { accountId: current.id, unclassified: true, from: '2025-10-02', to: '2025-10-05' },
      ids[2]!,
    );

    expect(place).toEqual({
      matches: true,
      position: 2,
      total: 3,
      previousId: ids[4],
      nextId: ids[1],
      page: 1,
      pageSize: 50,
      previousPage: 1,
      nextPage: 1,
    });
  });

  it('gives the list page the Transaction sits on, at the page size', async () => {
    const ids = await seed(days(5));
    // Newest first at 2 per page: Oct 5, 4 | Oct 3, 2 | Oct 1.
    const pages = await Promise.all(
      ids.map(async (id) => (await locateTransaction(t.ctx, { pageSize: 2 }, id)).page),
    );

    expect(pages).toEqual([3, 2, 2, 1, 1]);
  });

  it('puts the 50th Transaction on page 1 and the 51st on page 2 at the default page size', async () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({
      bookingDate: '2025-10-01',
      amountMinor: -(i + 1),
    }));
    const ids = await seed(rows);

    // Same date, so the latest entered comes first: ids[50] is 1st, ids[1] is 50th, ids[0] 51st.
    const fiftieth = await locateTransaction(t.ctx, {}, ids[1]!);
    const fiftyFirst = await locateTransaction(t.ctx, {}, ids[0]!);

    expect([fiftieth.position, fiftieth.page]).toEqual([50, 1]);
    expect([fiftyFirst.position, fiftyFirst.page]).toEqual([51, 2]);
  });

  it('gives the page a non-matching Transaction would sit on', async () => {
    const category = await groceries();
    const ids = await seed(days(5));
    await editClassification(t.ctx, ids[2]!, { categoryId: category.id });

    // Unclassified at 2 per page: Oct 5, 4 | (Oct 3 would sit here) Oct 2, 1.
    const place = await locateTransaction(t.ctx, { unclassified: true, pageSize: 2 }, ids[2]!);

    expect(place).toMatchObject({ matches: false, total: 4, page: 2 });
  });

  it('gives the list page each neighbour sits on', async () => {
    const ids = await seed(days(5));
    // Newest first at 2 per page: Oct 5, 4 | Oct 3, 2 | Oct 1.
    const third = await locateTransaction(t.ctx, { pageSize: 2 }, ids[2]!);
    const second = await locateTransaction(t.ctx, { pageSize: 2 }, ids[3]!);
    const first = await locateTransaction(t.ctx, { pageSize: 2 }, ids[4]!);

    expect([third.previousPage, third.nextPage]).toEqual([1, 2]);
    expect([second.previousPage, second.nextPage]).toEqual([1, 2]);
    expect([first.previousPage, first.nextPage]).toEqual([null, 1]);
  });

  it("gives the pages of a non-matching Transaction's neighbours", async () => {
    const category = await groceries();
    const ids = await seed(days(5));
    await editClassification(t.ctx, ids[2]!, { categoryId: category.id });

    // Unclassified at 2 per page: Oct 5, 4 | Oct 2, 1, with Oct 3 between Oct 4 and Oct 2.
    const place = await locateTransaction(t.ctx, { unclassified: true, pageSize: 2 }, ids[2]!);

    expect([place.previousPage, place.nextPage]).toEqual([1, 2]);
  });

  it('rejects an unknown Transaction', async () => {
    await expect(
      locateTransaction(t.ctx, {}, '00000000-0000-4000-8000-000000000000'),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(locateTransaction(t.ctx, {}, 'not-an-id')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('locateInLedger', () => {
  const OCTOBER = { from: '2025-10-01', to: '2025-10-31' };

  it('gives the position, total and neighbours in Ledger order, oldest first', async () => {
    const current = await account();
    const [oct1, oct2, oct3] = await seed(days(3), current);

    const place = await locateInLedger(t.ctx, { accountId: current.id, ...OCTOBER }, oct2!);

    expect(place).toEqual({
      matches: true,
      position: 2,
      total: 3,
      previousId: oct1,
      nextId: oct3,
    });
  });

  it("orders one day's Transactions in the Bank's order, the first entered first", async () => {
    const current = await account();
    const [a, b, c] = await seed(
      [
        { bookingDate: '2025-10-05', amountMinor: -100 },
        { bookingDate: '2025-10-05', amountMinor: -200 },
        { bookingDate: '2025-10-05', amountMinor: -300 },
      ],
      current,
    );

    const place = await locateInLedger(t.ctx, { accountId: current.id, ...OCTOBER }, b!);

    expect(place).toMatchObject({ position: 2, previousId: a, nextId: c });
  });

  it("steps within the Account and Period only, stopping at the Period's edges", async () => {
    const current = await account('Current');
    const savings = await account('Savings');
    // Sep 30 and Nov 1 fall just outside October; Savings' Oct 10 is another Account's.
    const [, oct1, oct15, oct31] = await seed(
      [
        { bookingDate: '2025-09-30', amountMinor: -100 },
        { bookingDate: '2025-10-01', amountMinor: -200 },
        { bookingDate: '2025-10-15', amountMinor: -300 },
        { bookingDate: '2025-10-31', amountMinor: -400 },
        { bookingDate: '2025-11-01', amountMinor: -500 },
      ],
      current,
    );
    await seed([{ bookingDate: '2025-10-10', amountMinor: 900 }], savings);
    const ledger = { accountId: current.id, ...OCTOBER };

    const first = await locateInLedger(t.ctx, ledger, oct1!);
    const last = await locateInLedger(t.ctx, ledger, oct31!);

    expect(first).toEqual({
      matches: true,
      position: 1,
      total: 3,
      previousId: null,
      nextId: oct15,
    });
    expect(last).toEqual({
      matches: true,
      position: 3,
      total: 3,
      previousId: oct15,
      nextId: null,
    });
  });

  it('keeps a reclassified Transaction in its place', async () => {
    const category = await groceries();
    const current = await account();
    const [oct1, oct2, oct3] = await seed(days(3), current);
    const ledger = { accountId: current.id, ...OCTOBER };
    const before = await locateInLedger(t.ctx, ledger, oct2!);

    await editClassification(t.ctx, oct2!, { categoryId: category.id, payeeName: 'Migros' });
    const after = await locateInLedger(t.ctx, ledger, oct2!);

    expect(after).toEqual(before);
    expect(after).toEqual({
      matches: true,
      position: 2,
      total: 3,
      previousId: oct1,
      nextId: oct3,
    });
  });

  it('gives the neighbours of a Transaction outside the Ledger, without a position', async () => {
    const current = await account();
    const [, oct2] = await seed(days(2), current);
    const [nov1] = await seed([{ bookingDate: '2025-11-01', amountMinor: -100 }], current);

    const place = await locateInLedger(t.ctx, { accountId: current.id, ...OCTOBER }, nov1!);

    expect(place).toEqual({
      matches: false,
      position: null,
      total: 2,
      previousId: oct2,
      nextId: null,
    });
  });

  it('rejects an unknown Transaction', async () => {
    const current = await account();
    const ledger = { accountId: current.id, ...OCTOBER };

    await expect(
      locateInLedger(t.ctx, ledger, '00000000-0000-4000-8000-000000000000'),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(locateInLedger(t.ctx, ledger, 'not-an-id')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
