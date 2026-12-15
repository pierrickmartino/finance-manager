import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { archiveAccount, createAccount, type Account } from '.';
import { readLedger } from './ledger';

const t = setupTestDatabase();

/** Read on 31 October 2025. */
const TODAY = '2025-10-31';

async function account(name = 'Current'): Promise<Account> {
  const bank = await createBank(t.ctx, { name: `Bank ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
    openingDate: null,
  });
}

describe("the Ledger's Period", () => {
  it('offers only the presets starting no earlier than the first Transaction', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-07-15', amountMinor: -1_000, rawDescription: 'FIRST' },
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'LATER' },
    ]);

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    // Last 90 days starts on 2 August, Quarter to date on 1 October; Last 6 months on 1 May.
    expect(ledger.presets).toEqual([
      'rolling-30-days',
      'rolling-60-days',
      'rolling-90-days',
      'quarter-to-date',
      'all-time',
    ]);
  });

  it('counts the first Balance snapshot when it comes before the first Transaction', async () => {
    const current = await account();
    await recordBalanceSnapshot(t.ctx, {
      accountId: current.id,
      date: '2025-01-01',
      balanceMinor: 50_000,
    });
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'ONLY' },
    ]);

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    expect(ledger.presets).toContain('year-to-date');
    expect(ledger.presets).not.toContain('rolling-12-months');
  });

  it('opens on Last 30 days when its latest Transaction is within them', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-03-01', amountMinor: -1_000, rawDescription: 'OLD' },
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'RECENT' },
    ]);

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    expect(ledger.preset).toBe('rolling-30-days');
    expect(ledger.period).toEqual({ from: '2025-10-02', to: TODAY });
  });

  it('opens on the shortest quick preset holding the latest Transaction', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-03-01', amountMinor: -1_000, rawDescription: 'OLD' },
      { bookingDate: '2025-08-15', amountMinor: -2_000, rawDescription: 'LATEST' },
    ]);

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    // Last 30 days start on 2 October, so would be empty; Last 90 days start on 3 August.
    expect(ledger.preset).toBe('rolling-90-days');
    expect(ledger.period).toEqual({ from: '2025-08-03', to: TODAY });
    expect(ledger.latestDate).toBe('2025-08-15');
  });

  it('opens on All time when no shorter quick preset holds the latest Transaction', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-03-01', amountMinor: -1_000, rawDescription: 'OLD' },
    ]);

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    expect(ledger.preset).toBe('all-time');
    expect(ledger.period).toEqual({ from: '2025-03-01', to: TODAY });
  });

  it('counts a later Balance snapshot as the latest data', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-03-01', amountMinor: -1_000, rawDescription: 'OLD' },
    ]);
    await recordBalanceSnapshot(t.ctx, {
      accountId: current.id,
      date: '2025-10-15',
      balanceMinor: 50_000,
    });

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    expect(ledger.preset).toBe('rolling-30-days');
  });

  it('opens an archived Account on All time, from its first Transaction', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-03-01', amountMinor: -1_000, rawDescription: 'OLD' },
    ]);
    await archiveAccount(t.ctx, current.id);

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    expect(ledger.preset).toBe('all-time');
    expect(ledger.period).toEqual({ from: '2025-03-01', to: TODAY });
  });

  it('starts All time at the first Balance snapshot when it is the earliest data', async () => {
    const current = await account();
    await recordBalanceSnapshot(t.ctx, {
      accountId: current.id,
      date: '2024-06-30',
      balanceMinor: 50_000,
    });
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'ONLY' },
    ]);

    const ledger = await readLedger(t.ctx, {
      accountId: current.id,
      preset: 'all-time',
      today: TODAY,
    });

    expect(ledger.period).toEqual({ from: '2024-06-30', to: TODAY });
  });

  it('opens on All time when Last 30 days would start before the first Transaction', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'RECENT' },
    ]);

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    expect(ledger.presets).toEqual(['all-time']);
    expect(ledger.preset).toBe('all-time');
    expect(ledger.period).toEqual({ from: '2025-10-20', to: TODAY });
  });

  it('reads a preset that is not offered as the one the Ledger opens on', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-09-01', amountMinor: -1_000, rawDescription: 'FIRST' },
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'RECENT' },
    ]);

    // Last 12 months would start a year before the Account's first Transaction.
    const ledger = await readLedger(t.ctx, {
      accountId: current.id,
      preset: 'rolling-12-months',
      today: TODAY,
    });

    expect(ledger.preset).toBe('rolling-30-days');
    expect(ledger.period).toEqual({ from: '2025-10-02', to: TODAY });
  });

  it('reads an unoffered preset as All time when Last 30 days is not offered either', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-20', amountMinor: -2_000, rawDescription: 'RECENT' },
    ]);

    const ledger = await readLedger(t.ctx, {
      accountId: current.id,
      preset: 'year-to-date',
      today: TODAY,
    });

    expect(ledger.preset).toBe('all-time');
    expect(ledger.period).toEqual({ from: '2025-10-20', to: TODAY });
  });

  it('offers only All time, over today, for an Account with no data yet', async () => {
    const current = await account();

    const ledger = await readLedger(t.ctx, { accountId: current.id, today: TODAY });

    expect(ledger.presets).toEqual(['all-time']);
    expect(ledger.period).toEqual({ from: TODAY, to: TODAY });
  });
});
