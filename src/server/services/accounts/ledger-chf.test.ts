import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { lastTwelveMonths, ledgerAccount } from '@test/support/ledger';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { createManualTransaction } from '../transactions/manual';
import { createAccount, type Account } from '.';

/* A non-CHF Account's Ledger: its opening and closing balances in CHF too. */

const t = setupTestDatabase();

describe('readLedger in CHF', () => {
  /**
   * A EUR Account opening at EUR 1'000, its data starting on 30 October 2024 with a Balance
   * snapshot of that balance, so Last 12 months is offered.
   */
  async function eurAccount(): Promise<Account> {
    const bank = await createBank(t.ctx, { name: 'Bank EUR' });
    const eur = await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Euro current',
      currency: 'EUR',
      iban: null,
      kind: 'current',
      importFormat: null,
      openingBalanceMinor: 100_000,
      openingDate: '2024-01-01',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: eur.id,
      date: '2024-10-30',
      balanceMinor: 100_000,
    });
    return eur;
  }

  it("gives a non-CHF Account's opening and closing balances in CHF, with the rate used", async () => {
    const eur = await eurAccount();
    await createManualTransaction(t.ctx, {
      accountId: eur.id,
      bookingDate: '2025-10-10',
      amountMinor: 100_000,
      description: 'SALARY',
    });
    // No rate on the opening balance's date (31 October 2024): the most recent earlier one counts.
    await seedEurRates(t.ctx, [
      ['2024-10-30', '0.93'],
      ['2025-10-31', '0.94'],
    ]);

    const ledger = await lastTwelveMonths(t.ctx, eur.id);

    expect(ledger.opening.balanceMinor).toBe(100_000);
    expect(ledger.closing.balanceMinor).toBe(200_000);
    expect(ledger.chf).toEqual({
      opening: {
        amountMinor: 93_000,
        rate: { currency: 'EUR', date: '2024-10-31', rateDate: '2024-10-30', rateToChf: '0.93' },
      },
      closing: {
        amountMinor: 188_000,
        rate: { currency: 'EUR', date: '2025-10-31', rateDate: '2025-10-31', rateToChf: '0.94' },
      },
    });
  });

  it('gives no CHF value, never zero, where no FX rate exists on or before the date', async () => {
    const eur = await eurAccount();
    await seedEurRates(t.ctx, [['2025-10-15', '0.94']]);

    const ledger = await lastTwelveMonths(t.ctx, eur.id);

    expect(ledger.chf?.opening).toBeNull();
    expect(ledger.chf?.closing).toMatchObject({ amountMinor: 94_000 });
  });

  it("values a snapshot-only Account's balances in CHF too", async () => {
    const eur = await eurAccount();
    await recordBalanceSnapshot(t.ctx, {
      accountId: eur.id,
      date: '2025-10-20',
      balanceMinor: 300_000,
    });
    await seedEurRates(t.ctx, [
      ['2024-10-30', '0.93'],
      ['2025-10-31', '0.94'],
    ]);

    const ledger = await lastTwelveMonths(t.ctx, eur.id);

    expect(ledger.mode).toBe('snapshots');
    expect(ledger.chf?.opening).toMatchObject({ amountMinor: 93_000 });
    expect(ledger.chf?.closing).toMatchObject({ amountMinor: 282_000 });
  });

  it('gives no CHF duplicate for a CHF Account', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedEurRates(t.ctx, [['2025-10-15', '0.94']]);

    const ledger = await lastTwelveMonths(t.ctx, current.id);

    expect(ledger.chf).toBeNull();
  });
});
