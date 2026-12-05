import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { createBank } from '../banks';
import { NotFoundError } from '../errors';
import { locateInAccountLedger } from './ledger-locate';
import { createAccount } from '.';

const t = setupTestDatabase();
const TODAY = '2025-10-31';

async function current() {
  const bank = await createBank(t.ctx, { name: 'UBS' });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Current',
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
  });
}

describe('locateInAccountLedger', () => {
  it('steps through the Ledger over the Period it opens on, Last 30 days', async () => {
    const account = await current();
    // Last 30 days on Oct 31 starts on Oct 2: Oct 1 is outside it.
    const [, oct2, oct20] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-10-01', amountMinor: -100 },
      { bookingDate: '2025-10-02', amountMinor: -200 },
      { bookingDate: '2025-10-20', amountMinor: -300 },
      { bookingDate: '2025-10-31', amountMinor: -400 },
    ]);

    const place = await locateInAccountLedger(
      t.ctx,
      { accountId: account.id, preset: undefined },
      oct2!,
      TODAY,
    );

    expect(place).toEqual({
      matches: true,
      position: 1,
      total: 3,
      previousId: null,
      nextId: oct20,
    });
  });

  it('steps through the Ledger over the Period preset asked for', async () => {
    const account = await current();
    const [oct1, oct2] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-10-01', amountMinor: -100 },
      { bookingDate: '2025-10-02', amountMinor: -200 },
    ]);

    const place = await locateInAccountLedger(
      t.ctx,
      { accountId: account.id, preset: 'all-time' },
      oct2!,
      TODAY,
    );

    expect(place).toMatchObject({ position: 2, total: 2, previousId: oct1, nextId: null });
  });

  it('steps through the Ledger it opens on when the preset asked for is not offered', async () => {
    const account = await current();
    // Last 12 months would start before Oct 1, so it reads as Last 30 days, from Oct 2.
    const [, oct2, oct20] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-10-01', amountMinor: -100 },
      { bookingDate: '2025-10-02', amountMinor: -200 },
      { bookingDate: '2025-10-20', amountMinor: -300 },
    ]);

    const place = await locateInAccountLedger(
      t.ctx,
      { accountId: account.id, preset: 'rolling-12-months' },
      oct2!,
      TODAY,
    );

    expect(place).toMatchObject({ position: 1, total: 2, previousId: null, nextId: oct20 });
  });

  it('rejects an unknown Account', async () => {
    const account = await current();
    const [oct1] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-10-01', amountMinor: -100 },
    ]);

    await expect(
      locateInAccountLedger(
        t.ctx,
        { accountId: '00000000-0000-4000-8000-000000000000', preset: undefined },
        oct1!,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
