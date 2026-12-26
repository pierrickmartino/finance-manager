import { expect, test, type Page } from '@playwright/test';
import { seedLifePolicy } from '../test/support/pension';
import { defaultTaxYear } from '../src/lib/tax/year';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { addTranche, createMortgage } from '../src/server/services/mortgages';
import { createHolder } from '../src/server/services/pension';
import { createRealEstate, recordValuation } from '../src/server/services/real-estate';
import { createTaxGroup, markCategory, setTaxFxRates } from '../src/server/services/tax';
import { splitTransaction } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { linkTransfer, transactionSide } from '../src/server/services/transfers';
import { textContrastFailures } from './support/contrast';
import { seedEurRates } from './support/eur-rates';
import { withServices } from './support/services';

/** The printed summary of the Tax file (ticket #551). */

const YEAR = defaultTaxYear(swissToday());

/** A household with something in every section of the Tax file, and an average rate for EUR. */
async function seedHousehold(suffix: string): Promise<void> {
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Print bank ${suffix}` });
    const open = (name: string, more: Partial<Parameters<typeof createAccount>[1]>) =>
      createAccount(ctx, {
        bankId: bank.id,
        name: `${name} ${suffix}`,
        kind: 'current',
        currency: 'CHF',
        openingBalanceMinor: 0,
        openingDate: `${YEAR}-01-01`,
        ...more,
      });
    const book = (accountId: string, amountMinor: number, description: string) =>
      createManualTransaction(ctx, {
        accountId,
        bookingDate: `${YEAR}-06-16`,
        amountMinor,
        description: `${description} ${suffix}`,
      });
    const holder = await createHolder(ctx, { name: `Anna ${suffix}` });
    const main = await open('Main', { openingBalanceMinor: 10_000_00 });
    await open('Euro', { currency: 'EUR', openingBalanceMinor: 2_000_00 });
    const loan = await open('Loan', { kind: 'loan', openingBalanceMinor: -400_000_00 });
    const viac = await open('Viac', { kind: '3a', holderId: holder.id });

    const home = await createRealEstate(ctx, { name: `House ${suffix}` });
    await recordValuation(ctx, home.id, { date: `${YEAR}-03-31`, amountMinor: 800_000_00 });
    const mortgage = await createMortgage(ctx, {
      name: `Mortgage ${suffix}`,
      realEstateId: home.id,
    });
    const tranche = await addTranche(ctx, mortgage.id, {
      accountId: loan.id,
      rateType: 'fixed',
      rateBasisPoints: 125,
      startDate: `${YEAR}-01-01`,
      maturityDate: `${YEAR + 10}-01-01`,
      amountBorrowedMinor: 400_000_00,
    });
    const group = await createCategoryGroup(ctx, { name: `Housing ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: `Costs ${suffix}` });
    const taxGroup = await createTaxGroup(ctx, { name: `Upkeep ${suffix}` });
    await markCategory(ctx, category.id, { taxGroupId: taxGroup.id });
    const payment = await book(main.id, -1_000_00, 'Payment');
    await splitTransaction(ctx, payment.id, [
      { amountMinor: -700_00, categoryId: category.id, trancheId: tranche.id },
      { amountMinor: -300_00, categoryId: category.id },
    ]);

    const paid = await book(main.id, -7_000_00, 'Pillar');
    const received = await book(viac.id, 7_000_00, 'Pillar');
    await linkTransfer(ctx, { sides: [transactionSide(paid.id), transactionSide(received.id)] });
    await book(viac.id, 12_34, 'Bonus');
    await seedLifePolicy(ctx, `Policy ${suffix}`, false, [[`${YEAR}-03-31`, 20_000_00]]);
    await setTaxFxRates(ctx, { year: YEAR, currency: 'EUR', average: '0.95', yearEnd: null });
  });
}

/** Later specs expect no Tax FX rate in the shared database. */
const removeTaxFxRates = () =>
  withServices((ctx) =>
    setTaxFxRates(ctx, { year: YEAR, currency: 'EUR', average: null, yearEnd: null }),
  );

const summaryOf = (page: Page) => page.getByRole('region', { name: `Tax file ${YEAR}` });

test('prints a short summary of the Tax file, black on white', async ({ page }) => {
  const suffix = `${Date.now()}`;
  const restore = await seedEurRates([[`${YEAR}-12-31`, '0.9300']]);
  try {
    await seedHousehold(suffix);
    await page.goto('/tax');
    const summary = summaryOf(page);
    await expect(summary).toHaveCount(0);
    await page.emulateMedia({ media: 'print' });
    await expect(summary).toBeVisible();

    const section = (name: string | RegExp) => summary.getByRole('region', { name });
    const row = (name: string | RegExp, text: string) =>
      section(name)
        .getByRole('listitem')
        .filter({ hasText: `${text} ${suffix}` });
    const incomplete = section('What is incomplete').getByRole('listitem');
    await expect(incomplete.filter({ hasText: 'EUR has no 31 December rate' })).toBeVisible();
    // 1,000 less the 700 of Mortgage interest
    await expect(row('Tax groups', 'Upkeep')).toContainText(/CHF -300.*700/);
    await expect(row('Mortgage interest', 'Mortgage')).toContainText('CHF -700');
    await expect(row('3a contributions', 'Anna')).toContainText(/CHF 7.000/);
    await expect(row('3a contributions', 'Anna')).toContainText(`Viac ${suffix}`);
    // 10,000 - 1,000 - 7,000, then 2,000.00 × 0.93
    await expect(row(/^Balances on/, 'Main')).toContainText(/2.000\.00/);
    await expect(row(/^Balances on/, 'Euro')).toContainText(/1.860\.00.*0\.9300, FX rate/);
    await expect(row(/^Debts on/, 'Loan')).toContainText(/CHF 400.000\.00/);
    await expect(row(/^Life policies/, 'Policy')).toContainText(/20.000\.00/);
    for (const held of [/^Balances on/, /^Debts on/]) {
      await expect(section(held).getByText(/^Total\b/)).toBeVisible();
    }
    await expect(row(/^Real Estate/, 'House')).toBeVisible();
    await expect(
      section('Rates used').getByRole('listitem').filter({ hasText: 'EUR' }),
    ).toContainText(/Average rate 0\.9500.*31 December rate not entered/);

    // No Transaction, navigation or control, and nothing of the screen's page
    await expect(summary).not.toContainText(`Bonus ${suffix}`);
    for (const role of ['link', 'button', 'textbox', 'combobox', 'navigation'] as const) {
      await expect(page.getByRole(role)).toHaveCount(0);
    }
    await expect(page.getByTestId('page-header')).toBeHidden();

    const [paper, ink] = await summary.evaluate((element) => [
      getComputedStyle(document.body).backgroundColor,
      getComputedStyle(element).color,
    ]);
    expect([paper, ink]).toEqual(['rgb(255, 255, 255)', 'rgb(0, 0, 0)']);
    expect((await textContrastFailures(page)).failures).toEqual([]);
    const rowBreaks = await summary
      .getByRole('listitem')
      .evaluateAll((rows) => rows.map((item) => getComputedStyle(item).breakInside));
    expect(new Set(rowBreaks)).toEqual(new Set(['avoid']));
  } finally {
    await removeTaxFxRates();
    await withServices(restore);
  }
});

test('prints the same whatever is unfolded, or open over the page', async ({ page }) => {
  const suffix = `${Date.now()}`;
  await withServices((ctx) => createTaxGroup(ctx, { name: `Fold ${suffix}` }));
  await page.goto('/tax');
  await page.emulateMedia({ media: 'print' });
  // Not by role: an open drawer hides the page behind it from assistive technology
  const summary = page.locator('[data-print-view]');
  await expect(summary).toContainText(`Fold ${suffix}`);
  await expect(summary).toBeVisible();
  const folded = await summary.innerText();

  await page.emulateMedia({ media: 'screen' });
  await page.getByLabel(`Edit Fold ${suffix}`, { exact: true }).click();
  await page.getByRole('link', { name: 'Add Tax group' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.emulateMedia({ media: 'print' });

  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(summary).toBeVisible();
  expect(await summary.innerText()).toBe(folded);
});

test('opens the browser’s print dialog from the page', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => document.documentElement.setAttribute('data-printed', '');
  });
  await page.goto('/tax');
  await page.getByTestId('page-header').getByRole('button', { name: 'Print' }).click();
  await expect(page.locator('html[data-printed]')).toHaveCount(1);
});

test('leaves the print of another page alone', async ({ page }) => {
  await page.goto('/accounts');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('page-header')).toBeVisible();
});
