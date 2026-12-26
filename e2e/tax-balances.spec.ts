import { expect, test, type Page } from '@playwright/test';
import { seedLifePolicy } from '../test/support/pension';
import { defaultTaxYear, yearOf } from '../src/lib/tax/year';
import { createAccount } from '../src/server/services/accounts';
import { recordBalanceSnapshot } from '../src/server/services/balance-snapshots';
import { createBank } from '../src/server/services/banks';
import { swissToday } from '../src/server/services/fx/dates';
import { createRealEstate, recordValuation } from '../src/server/services/real-estate';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** Balances and debts on the last day of a Tax year (ticket #548). */

const YEAR = defaultTaxYear(swissToday());
const LAST_DAY = `${YEAR}-12-31`;

/** A Bank with a current Account, a loan and a 3a, a Life policy and a Real Estate, all held. */
async function seedHoldings(suffix: string): Promise<void> {
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Tax bank ${suffix}` });
    const base = { bankId: bank.id, currency: 'CHF', iban: null };
    const main = await createAccount(ctx, {
      ...base,
      name: `Main ${suffix}`,
      kind: 'current',
      openingBalanceMinor: 1_000_00,
    });
    await createManualTransaction(ctx, {
      accountId: main.id,
      bookingDate: `${YEAR}-06-15`,
      amountMinor: -250_00,
      description: 'Tax balance seed',
    });
    await recordBalanceSnapshot(ctx, { accountId: main.id, date: LAST_DAY, balanceMinor: 800_00 });
    await createAccount(ctx, {
      ...base,
      name: `Loan ${suffix}`,
      kind: 'loan',
      openingBalanceMinor: -5_000_00,
    });
    await createAccount(ctx, {
      ...base,
      name: `Third pillar ${suffix}`,
      kind: '3a',
      openingBalanceMinor: 7_000_00,
    });
    await seedLifePolicy(ctx, `Policy ${suffix}`, false, [[`${YEAR}-03-31`, 20_000_00]]);
    const home = await createRealEstate(ctx, { name: `Home ${suffix}` });
    await recordValuation(ctx, home.id, { date: `${YEAR}-03-31`, amountMinor: 800_000_00 });
  });
}

const region = (page: Page, name: RegExp) => page.getByRole('region', { name });

test('lists what was held and owed on 31 December', async ({ page }) => {
  const suffix = `${Date.now()}`;
  await seedHoldings(suffix);
  await page.goto('/tax');

  const balances = region(page, /^Balances on /);
  const main = balances.getByRole('row', { name: `Main ${suffix}` });
  // 1000.00 - 250.00 = 750.00, 50.00 under the Statement balance
  await expect(main).toContainText(/750\.00/);
  await expect(main.getByRole('cell').nth(1)).toHaveText(/800\.00Balance is .*50\.00 lower/);
  await expect(balances).toContainText('Pension assets are left out');
  await expect(balances).not.toContainText(`Third pillar ${suffix}`);
  await expect(balances).not.toContainText(`Loan ${suffix}`);

  const loan = region(page, /^Debts on /).getByRole('row', { name: `Loan ${suffix}` });
  await expect(loan).toContainText(/CHF 5.000\.00/);
  await expect(loan).not.toContainText('CHF -');

  // Other specs add Accounts of their own, so only the shape of a total is known here
  for (const list of [balances, region(page, /^Debts on /)]) {
    const total = list.getByRole('row', { name: /^Total/ });
    await expect(total.getByTitle(/\.\d\d$/).filter({ visible: true })).toHaveText(/CHF [^.]*\d$/);
  }

  const policy = region(page, /^Life policies not tied to 3a on /).getByRole('row', {
    name: `Policy ${suffix}`,
  });
  await expect(policy).toContainText(/20.000\.00/);

  // One more than the policy above: the list is long enough for a total
  await withServices((ctx) =>
    seedLifePolicy(ctx, `Second policy ${suffix}`, false, [[`${YEAR}-03-31`, 5_000_00]]),
  );
  await page.reload();
  await expect(
    region(page, /^Life policies not tied to 3a on /).getByRole('row', { name: /^Total/ }),
  ).toHaveCount(1);

  const realEstate = region(page, /^Real Estate held on /);
  await expect(realEstate.getByRole('listitem').filter({ hasText: suffix })).toHaveText(
    `Home ${suffix}`,
  );
  expect((await textContrastFailures(page)).failures).toEqual([]);
});

test('labels the balances of the current year as of today', async ({ page }) => {
  await page.goto(`/tax?year=${yearOf(swissToday())}`);
  await expect(region(page, /^Balances as of today, /)).toBeVisible();
  await expect(region(page, /^Debts as of today, /)).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('keeps the Statement balance and scrolls down only', async ({ page }) => {
    const suffix = `${Date.now()}`;
    await seedHoldings(suffix);
    await page.goto('/tax');

    const main = region(page, /^Balances on /).getByRole('row', { name: `Main ${suffix}` });
    await expect(main.getByText('Statement balance')).toBeVisible();
    await expect(main.getByText(/50\.00 lower/).filter({ visible: true })).toHaveCount(1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    const total = region(page, /^Balances on /).getByRole('row', { name: /^Total/ });
    await expect(total.getByTitle(/\.\d\d$/).filter({ visible: true })).toHaveCount(1);
    const link = main.getByRole('link', { name: `Main ${suffix}` });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await main.scrollIntoViewIfNeeded();
  });
});
