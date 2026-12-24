import { expect, test, type Page } from '@playwright/test';
import { seedUbsAccount } from './support/transactions';

/**
 * Figures and formats (docs/design-system.md, Figures): one size for the number a page is about,
 * totals in whole francs with their cents a hover away, and dates as Settings writes them.
 */

const CENTS = /\.\d{2}\b/;
const DATE_IN_WORDS = /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/;

/** Each page's headline total, by the label over it. */
const TOTALS = [
  { path: '/analytics', label: 'Net worth' },
  { path: '/accounts', label: 'Net worth' },
  { path: '/categories', label: 'Money in' },
];

const figure = (page: Page, label: string) =>
  page.getByRole('main').getByRole('group', { name: label, exact: true });

/** The size of the largest amount in a figure, in px. */
const amountSize = (page: Page, label: string): Promise<number> =>
  figure(page, label).evaluate((group) =>
    Math.max(
      ...[...group.querySelectorAll('*')]
        .filter((element) => element.textContent?.startsWith('CHF'))
        .map((element) => parseFloat(getComputedStyle(element).fontSize)),
    ),
  );

for (const { width, size } of [
  { width: 1440, size: 30 },
  { width: 390, size: 20 },
]) {
  test(`states every headline total in whole francs at ${size}px, ${width}px wide`, async ({
    page,
  }) => {
    await seedUbsAccount('Figures');
    await page.setViewportSize({ width, height: 900 });

    for (const { path, label } of TOTALS) {
      await page.goto(path);
      const total = figure(page, label).getByText(/^CHF/).first();
      await expect(total, path).toBeVisible();
      await expect(total, path).not.toHaveText(CENTS);
      expect(await amountSize(page, label), path).toBe(size);
    }
  });
}

test("keeps a total's cents in its tooltip", async ({ page }) => {
  await seedUbsAccount('Figures cents');

  await page.goto('/accounts');

  await expect(figure(page, 'Net worth').getByTitle(CENTS).first()).toBeVisible();
});

test("writes a Period's dates as Settings does, never in words", async ({ page }) => {
  await seedUbsAccount('Figures dates');

  for (const path of ['/analytics', '/categories', '/payees', '/tags']) {
    await page.goto(path);
    const header = page.getByTestId('page-header');
    // The page's own, once its placeholder's has gone.
    await expect(header, path).toHaveCount(1);
    await expect(header, path).toContainText(/\d{2}\.\d{2}\.\d{4} – \d{2}\.\d{2}\.\d{4}/);
    await expect(header, path).not.toContainText(DATE_IN_WORDS);
  }
});
