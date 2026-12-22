import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { createBank } from '../banks';
import { createAccount, type Account } from '.';
import { latestTransactionDate } from './latest-transaction';

const t = setupTestDatabase();

async function account(name: string): Promise<Account> {
  const bank = await createBank(t.ctx, { name: `Bank ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: null,
    openingBalanceMinor: 0,
    openingDate: null,
  });
}

describe('latestTransactionDate', () => {
  it("reads the Account's own latest Transaction, whatever the others hold", async () => {
    const current = await account('Current');
    const other = await account('Other');
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'LATEST' },
      { bookingDate: '2025-07-15', amountMinor: -1_000, rawDescription: 'FIRST' },
    ]);
    await seedTransactions(t.ctx.db, other, [
      { bookingDate: '2025-12-01', amountMinor: -500, rawDescription: 'ELSEWHERE' },
    ]);

    expect(await latestTransactionDate(t.ctx, current.id)).toBe('2025-10-20');
  });

  it('is null for an Account without Transactions', async () => {
    const empty = await account('Empty');

    expect(await latestTransactionDate(t.ctx, empty.id)).toBeNull();
  });
});
