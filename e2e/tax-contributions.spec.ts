import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { swissToday } from '../src/server/services/fx/dates';
import { createHolder } from '../src/server/services/pension';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { linkTransfer, transactionSide } from '../src/server/services/transfers';
import { defaultTaxYear } from '../src/lib/tax/year';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** The Tax file's 3a contributions (spec #541), per Holder and 3a Account. */

const YEAR = defaultTaxYear(swissToday());

/** A Holder's 3a that received a linked payment of CHF 7,000 and interest of CHF 12.34. */
async function seedContribution(suffix: string) {
  const names = {
    holder: `Anna ${suffix}`,
    account: `Viac ${suffix}`,
    interest: `Bonus ${suffix}`,
  };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `3a bank ${suffix}` });
    const holder = await createHolder(ctx, { name: names.holder });
    const shared = { bankId: bank.id, currency: 'CHF', openingBalanceMinor: 0 };
    const main = await createAccount(ctx, { ...shared, name: `Main ${suffix}`, kind: 'current' });
    const viac = await createAccount(ctx, {
      ...shared,
      name: names.account,
      kind: '3a',
      holderId: holder.id,
    });
    const book = (accountId: string, amountMinor: number, description: string) =>
      createManualTransaction(ctx, {
        accountId,
        bookingDate: `${YEAR}-06-01`,
        amountMinor,
        description,
      });
    const paid = await book(main.id, -7_000_00, `Payment ${suffix}`);
    const received = await book(viac.id, 7_000_00, `Payment ${suffix}`);
    await linkTransfer(ctx, { sides: [transactionSide(paid.id), transactionSide(received.id)] });
    await book(viac.id, 12_34, names.interest);
  });
  return names;
}

test('shows a Holder’s 3a contributions and opens the money not counted', async ({ page }) => {
  const suffix = String(Date.now());
  const { holder, account, interest } = await seedContribution(suffix);

  await page.goto('/tax');

  const section = page.getByRole('region', { name: '3a contributions' });
  const row = section
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: holder, exact: true }) });
  await expect(row.getByRole('link', { name: `Total of ${holder}` })).toContainText("CHF 7'000");
  await expect(row.getByRole('listitem').filter({ hasText: account })).toContainText("CHF 7'000");

  const notCounted = section.getByRole('table', { name: 'Money into a 3a not counted' });
  await expect(notCounted).not.toContainText(`Payment ${suffix}`);
  await expect(notCounted.getByRole('row', { name: interest })).toContainText('CHF 12.34');
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await notCounted.getByRole('link', { name: interest }).click();
  await expect(page).toHaveURL(/\/transactions\/[0-9a-f-]+$/);
});

test('opens the Transactions behind a Holder’s total and a 3a Account’s', async ({ page }) => {
  const suffix = String(Date.now());
  const { holder, account } = await seedContribution(suffix);
  const section = page.getByRole('region', { name: '3a contributions' });
  const rows = page
    .getByRole('table', { name: 'Transactions and Split lines' })
    .locator('tbody tr');

  for (const { link, title } of [
    { link: `Total of ${holder}`, title: `3a contributions, ${holder}` },
    { link: new RegExp(`^${account}`), title: `3a contributions, ${holder} · ${account}` },
  ]) {
    await page.goto('/tax');
    await section.getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    // The payment, without the interest
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(`Payment ${suffix}`);
  }
});
