import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { TODAY, lastTwelveMonths, ledgerAccount } from '@test/support/ledger';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { readLedger } from './ledger';

/*
 * The Ledger of an Account with no Transactions: its Balance snapshots, or nothing yet. Its
 * Period starts at its first Balance snapshot at the earliest, so its opening balance is always
 * in the balance on top, never a row of its own.
 */

const t = setupTestDatabase();

describe('readLedger: an Account with no Transactions', () => {
  it('lists its Balance snapshots in the Period, each with the change since the one before', async () => {
    const loan = await ledgerAccount(t.ctx, 'Loan', {
      openingBalanceMinor: -500_000,
      openingDate: '2024-01-01',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2024-10-30',
      balanceMinor: -400_000,
    });
    const oct10 = await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-10-10',
      balanceMinor: -390_000,
    });
    const oct25 = await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-10-25',
      balanceMinor: -395_000,
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-11-05',
      balanceMinor: -380_000,
    });

    const ledger = await lastTwelveMonths(t.ctx, loan.id);

    expect(ledger.mode).toBe('snapshots');
    expect(ledger.opening).toEqual({ date: '2024-10-31', balanceMinor: -400_000 });
    expect(ledger.rows).toEqual([
      {
        kind: 'snapshot',
        id: oct10.id,
        date: '2025-10-10',
        amountMinor: 10_000,
        balanceAfterMinor: -390_000,
      },
      {
        kind: 'snapshot',
        id: oct25.id,
        date: '2025-10-25',
        amountMinor: -5_000,
        balanceAfterMinor: -395_000,
      },
    ]);
    expect(ledger.closing).toEqual({ date: '2025-10-31', balanceMinor: -395_000 });
  });

  it('is empty without Balance snapshots either, keeping its opening balance', async () => {
    const fresh = await ledgerAccount(t.ctx, 'Fresh', {
      openingBalanceMinor: 25_000,
      openingDate: '2024-01-01',
    });

    const ledger = await readLedger(t.ctx, { accountId: fresh.id, today: TODAY });

    expect(ledger.mode).toBe('empty');
    expect(ledger.rows).toEqual([]);
    expect(ledger.opening.balanceMinor).toBe(25_000);
    expect(ledger.closing.balanceMinor).toBe(25_000);
  });

  it('opens a snapshot-only Ledger on All time from its first Balance snapshot, on its opening balance', async () => {
    const loan = await ledgerAccount(t.ctx, 'Loan', {
      openingBalanceMinor: -500_000,
      openingDate: '2024-01-01',
    });
    const oct10 = await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-10-10',
      balanceMinor: -390_000,
    });

    const ledger = await readLedger(t.ctx, { accountId: loan.id, today: TODAY });

    expect(ledger.mode).toBe('snapshots');
    expect(ledger.preset).toBe('all-time');
    expect(ledger.presets).not.toContain('year-to-date');
    expect(ledger.period).toEqual({ from: '2025-10-10', to: TODAY });
    expect(ledger.opening).toEqual({ date: '2025-10-09', balanceMinor: -500_000 });
    expect(ledger.rows).toEqual([
      {
        kind: 'snapshot',
        id: oct10.id,
        date: '2025-10-10',
        amountMinor: 110_000,
        balanceAfterMinor: -390_000,
      },
    ]);
  });

  it('offers an empty Ledger All time alone', async () => {
    const fresh = await ledgerAccount(t.ctx, 'Fresh');

    const ledger = await readLedger(t.ctx, { accountId: fresh.id, today: TODAY });

    expect(ledger.mode).toBe('empty');
    expect(ledger.preset).toBe('all-time');
    expect(ledger.presets).toEqual(['all-time']);
    expect(ledger.rows).toEqual([]);
  });
});
