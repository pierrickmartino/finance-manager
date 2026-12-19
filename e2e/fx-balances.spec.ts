import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { backfillRates, type EcbRateSource } from '../src/server/services/fx';
import { accountDetail, accountListEntry } from './support/accounts';
import { withServices } from './support/services';

/** The only test double: an ECB that publishes 0.9324 CHF per EUR on weekdays. */
const ecb: EcbRateSource = {
  async fetchReferenceRates({ from, to }) {
    const days = [];
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`);) {
      if (d.getUTCDay() % 6 !== 0) {
        days.push({ date: d.toISOString().slice(0, 10), perEur: { CHF: '0.9324' } });
      }
      d = new Date(d.getTime() + 24 * 60 * 60 * 1000);
    }
    return days;
  },
};

test('shows Account balances in CHF at the rate of the chosen date, and warns of stale rates', async ({
  page,
}) => {
  const suffix = Date.now();
  await withServices(async (ctx) => {
    // Rates for early March 2025 only, so the newest rate is always stale.
    await backfillRates(ctx, ecb, { from: '2025-03-03', to: '2025-03-10' });
    const bank = await createBank(ctx, { name: `Crédit Agricole ${suffix}` });
    const base = { bankId: bank.id, kind: 'current' as const, importFormat: null };
    await createAccount(ctx, {
      ...base,
      name: `Euros ${suffix}`,
      currency: 'EUR',
      openingBalanceMinor: 100_000,
      openingDate: '2021-01-01',
    });
    await createAccount(ctx, {
      ...base,
      name: `Francs ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 50_000,
      openingDate: '2021-01-01',
    });
  });

  await page.goto('/accounts');
  await expect(page.getByRole('status').filter({ hasText: 'FX rates are stale' })).toContainText(
    'The newest FX rate is from 2025-03-10',
  );

  // Saturday 8 March 2025: valued at Friday's rate. The date keeps the selected Account.
  await accountListEntry(page, `Euros ${suffix}`).click();
  await page.getByLabel('Balances on', { exact: true }).fill('2025-03-08');
  await page.getByRole('button', { name: 'Show balances' }).click();
  await expect(page).toHaveURL(/date=2025-03-08/);
  const euros = accountDetail(page, `Euros ${suffix}`);
  await expect(euros).toContainText("EUR 1'000.00");
  await expect(euros).toContainText('CHF 932.40');
  await expect(euros).toContainText('at 0.9324 (07.03.2025)');
  await expect(accountListEntry(page, `Francs ${suffix}`)).toContainText('CHF 500.00');

  // Open, but before any EUR rate: the Bank's total sums its francs, marked partial, and the row
  // left out says why.
  await page.getByLabel('Balances on', { exact: true }).fill('2024-06-30');
  await page.getByRole('button', { name: 'Show balances' }).click();
  await expect(euros).toContainText("EUR 1'000.00");
  await expect(euros).toContainText('No FX rate');
  const bankGroup = page
    .getByRole('navigation', { name: 'Account list' })
    .getByRole('region', { name: `Crédit Agricole ${suffix}` });
  await expect(bankGroup.getByRole('heading')).toHaveText(`Crédit Agricole ${suffix}`);
  await expect(bankGroup).toContainText('CHF 500.00 (partial)');
  await expect(accountListEntry(page, `Euros ${suffix}`)).toContainText('No FX rate');
  await expect(
    page.getByRole('group', { name: 'Net worth' }).getByRole('link', { name: `Euros ${suffix}` }),
  ).toBeVisible();

  // Before the opening date: not open yet, neither an amount nor a change.
  await page.getByLabel('Balances on', { exact: true }).fill('2020-12-31');
  await page.getByRole('button', { name: 'Show balances' }).click();
  await expect(euros).toContainText('Not open yet');
  await expect(euros).toContainText("Opens on 01.01.2021 with EUR 1'000.00");
  await expect(euros).not.toContainText('EUR 0.00');
  await expect(accountListEntry(page, `Euros ${suffix}`)).toContainText('Not open yet');
  await expect(bankGroup).toContainText('No CHF total');
});

test('shows today’s balances for a date still to come, and says so', async ({ page }) => {
  await page.goto('/accounts?date=2999-01-01');
  await expect(
    page.getByText("01.01.2999 is still to come, so these are today's balances."),
  ).toBeVisible();
  await expect(page.getByLabel('Balances on', { exact: true })).not.toHaveValue('01.01.2999');
});
