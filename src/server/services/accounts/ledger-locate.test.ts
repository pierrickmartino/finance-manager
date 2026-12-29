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
  it('steps through the Ledger over the Period it opens on, Last 12 months', async () => {
    const account = await current();
    // Last 12 months on 31 October 2025 starts on 1 November 2024: the day before is outside it.
    const [, nov1, nov10] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2024-10-31', amountMinor: -100 },
      { bookingDate: '2024-11-01', amountMinor: -200 },
      { bookingDate: '2025-10-20', amountMinor: -300 },
      { bookingDate: '2025-10-31', amountMinor: -400 },
    ]);

    const place = await locateInAccountLedger(
      t.ctx,
      { accountId: account.id, preset: undefined },
      nov1!,
      TODAY,
    );

    expect(place).toEqual({
      matches: true,
      position: 1,
      total: 3,
      previousId: null,
      nextId: nov10,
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
    // Last 24 months would start before the data, so it reads as Last 12 months.
    const [, nov1, nov10] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2024-10-31', amountMinor: -100 },
      { bookingDate: '2024-11-01', amountMinor: -200 },
      { bookingDate: '2025-10-20', amountMinor: -300 },
    ]);

    const place = await locateInAccountLedger(
      t.ctx,
      { accountId: account.id, preset: 'rolling-24-months' },
      nov1!,
      TODAY,
    );

    expect(place).toMatchObject({ position: 1, total: 2, previousId: null, nextId: nov10 });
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
