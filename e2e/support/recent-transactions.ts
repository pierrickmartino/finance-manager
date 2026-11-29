import { expect, type Page } from '@playwright/test';
import { createAccount } from '../../src/server/services/accounts';
import { createBank } from '../../src/server/services/banks';
import { swissToday } from '../../src/server/services/fx/dates';
import { createManualTransaction } from '../../src/server/services/transactions/manual';
import { linkTransfer, transactionSide } from '../../src/server/services/transfers';
import { withServices } from './services';

/**
 * What the Recent transactions checks share (analytics.spec.ts, dashboards.spec.ts): a received
 * Transaction, a paid one and a confirmed Transfer pair, all booked today so they are the latest
 * six's newest, and a check of each row's direction as a screen reader hears it.
 *
 * They stay the newest because the list sorts by booking date then entry order (an identity, so
 * later bookings sort first), no spec books a Transaction after today, and Playwright runs one
 * test at a time on a database of its own (playwright.config.ts): nothing books between the seed
 * and the check.
 */

/** The seeded Transactions' descriptions, each with the direction its row should read. */
export type DirectionRows = [description: string, label: 'Received' | 'Paid' | 'Transfer'][];

export async function seedDirections(suffix: number): Promise<DirectionRows> {
  const received = `Recent refund ${suffix}`;
  const paid = `Recent bakery ${suffix}`;
  const sent = `Recent savings out ${suffix}`;
  const arrived = `Recent savings in ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Recent bank ${suffix}` });
    const account = (name: string) =>
      createAccount(ctx, {
        bankId: bank.id,
        kind: 'current',
        importFormat: null,
        name: `Recent ${name} ${suffix}`,
        currency: 'CHF',
        openingBalanceMinor: 1_000_00,
        openingDate: '2021-01-01',
      });
    const current = await account('Current');
    const savings = await account('Savings');
    const today = swissToday();
    const book = (accountId: string, amountMinor: number, description: string) =>
      createManualTransaction(ctx, { accountId, bookingDate: today, amountMinor, description });
    await book(current.id, 25_50, received);
    await book(current.id, -7_80, paid);
    const out = await book(current.id, -200_00, sent);
    const into = await book(savings.id, 200_00, arrived);
    await linkTransfer(ctx, { sides: [transactionSide(out.id), transactionSide(into.id)] });
  });
  return [
    [received, 'Received'],
    [paid, 'Paid'],
    [sent, 'Transfer'],
    [arrived, 'Transfer'],
  ];
}

/** Each seeded row of Recent transactions is a link whose name opens with its direction. */
export async function expectDirections(page: Page, rows: DirectionRows): Promise<void> {
  const recent = page.getByRole('region', { name: 'Recent transactions' });
  for (const [description, label] of rows) {
    await expect(recent.getByRole('link', { name: new RegExp(description) })).toHaveAccessibleName(
      new RegExp(`^${label}\\b`),
    );
  }
}
