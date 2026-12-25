import { expect, test, type Page } from '@playwright/test';
import { defaultTaxYear, yearOf } from '../src/lib/tax/year';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { createTaxGroup, markCategory, setTaxFxRates } from '../src/server/services/tax';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { textContrastFailures } from './support/contrast';
import { seedEurRates } from './support/eur-rates';
import { withServices } from './support/services';

/** Entering the tax authority's rates and converting the Tax file at them (ticket #549). */

const YEAR = defaultTaxYear(swissToday());

/** EUR 1000.00 spent in the Tax year under a marked Category, from an Account opened with 3000.00. */
async function seedEuroSpending(suffix: string): Promise<void> {
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Tax bank ${suffix}` });
    const group = await createCategoryGroup(ctx, { name: `Costs ${suffix}`, type: 'expense' });
    const doctor = await createCategory(ctx, { groupId: group.id, name: `Doctor ${suffix}` });
    const taxGroup = await createTaxGroup(ctx, { name: `Health ${suffix}` });
    await markCategory(ctx, doctor.id, { taxGroupId: taxGroup.id });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name: `Euro ${suffix}`,
      kind: 'current',
      currency: 'EUR',
      openingBalanceMinor: 3_000_00,
    });
    const { id } = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: `${YEAR}-06-16`,
      amountMinor: -1_000_00,
      description: `Clinic ${suffix}`,
    });
    await editClassification(ctx, id, { categoryId: doctor.id });
  });
}

/** Later specs expect no Tax FX rate in the shared database. */
const removeTaxFxRates = () =>
  withServices((ctx) =>
    setTaxFxRates(ctx, { year: YEAR, currency: 'EUR', average: null, yearEnd: null }),
  );

const ratesForm = (page: Page) => page.getByRole('form', { name: 'Tax FX rates, EUR' });

test('enters the rates, sees the totals change and removes one', async ({ page }) => {
  const suffix = `${Date.now()}`;
  const restore = await seedEurRates([
    [`${YEAR}-06-16`, '0.9400'],
    [`${YEAR}-12-31`, '0.9300'],
  ]);
  try {
    await seedEuroSpending(suffix);
    await page.goto('/tax');
    const total = page.getByRole('link', { name: `Total of Health ${suffix}` });
    const balance = page.getByRole('row', { name: `Euro ${suffix}` });
    const problem = page
      .getByRole('region', { name: 'What is incomplete' })
      .getByRole('listitem')
      .filter({ hasText: /^EUR has/ });
    // 1000.00 × 0.94, then 2000.00 × 0.93
    await expect(total).toContainText('-940');
    await expect(balance).toContainText(/1.860\.00at 0\.9300, FX rate/);
    await expect(problem).toContainText('no average rate and no 31 December rate');

    await problem.getByRole('link', { name: 'Enter the rates' }).click();
    const form = ratesForm(page);
    await expect(page.getByRole('heading', { name: 'Tax FX rates' })).toBeInViewport();
    await form.getByLabel('Average rate').fill('0');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form.getByRole('alert')).toContainText('average rate must be greater than zero');

    await form.getByLabel('Average rate').fill('0.95');
    await form.getByLabel('31 December rate').fill('0.92');
    await form.getByRole('button', { name: 'Save' }).click();
    // 1000.00 × 0.95, then 2000.00 × 0.92
    await expect(total).toContainText('-950');
    await expect(balance).toContainText(/1.840\.00at 0\.9200, Tax FX rate/);
    await expect(problem).toHaveCount(0);
    await expect(form.getByLabel('Average rate')).toHaveValue('0.9500');
    expect((await textContrastFailures(page)).failures).toEqual([]);

    await form.getByLabel('31 December rate').fill('');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(balance).toContainText('at 0.9300, FX rate');
    await expect(problem).toContainText('EUR has no 31 December rate');
    await expect(total).toContainText('-950');

    await total.click();
    await expect(page.getByRole('row', { name: `Clinic ${suffix}` })).toContainText(
      /-950\.00.*at 0\.9500, Tax FX rate/,
    );
  } finally {
    await removeTaxFxRates();
    await withServices(restore);
  }
});

test('asks for no 31 December rate while the year is running', async ({ page }) => {
  await seedEuroSpending(`${Date.now()}`);
  await page.goto(`/tax?year=${yearOf(swissToday())}`);

  await expect(ratesForm(page).getByLabel('Average rate')).toBeVisible();
  await expect(ratesForm(page).getByLabel('31 December rate')).toHaveCount(0);
  await expect(page.getByText('Balances and debts take today’s FX rate')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('shows the rates without scrolling sideways', async ({ page }) => {
    await seedEuroSpending(`${Date.now()}`);
    await page.goto('/tax');
    await expect(ratesForm(page).getByRole('button', { name: 'Save' })).toBeVisible();
    await ratesForm(page).scrollIntoViewIfNeeded();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
