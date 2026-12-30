import { expect, test, type Page } from '@playwright/test';
import { swissToday } from '../src/server/services/fx/dates';
import { defaultTaxYear, yearOf } from '../src/lib/tax/year';
import { touchHeight } from './support/touch';
import { chooseOption } from './support/accounts';

/** Choosing the Tax year of the Tax file (ticket #543). */

const TODAY = swissToday();
const LAST_COMPLETE = defaultTaxYear(TODAY);
const CURRENT = yearOf(TODAY);

const yearField = (page: Page) => page.getByRole('combobox', { name: 'Tax year' });
const context = (page: Page) => page.getByTestId('page-header');

test('opens on the last complete Tax year and keeps another one in the URL', async ({ page }) => {
  await page.goto('/tax');
  await expect(yearField(page)).toHaveText(String(LAST_COMPLETE));
  await expect(context(page)).toContainText(`Tax year ${LAST_COMPLETE},`);

  await chooseOption(yearField(page), `${CURRENT} to date`);
  await expect(page).toHaveURL(`/tax?year=${CURRENT}`);
  await expect(context(page)).toContainText(`Tax year ${CURRENT} to date,`);

  await page.reload();
  await expect(yearField(page)).toHaveText(`${CURRENT} to date`);
  await expect(context(page)).toContainText(`Tax year ${CURRENT} to date,`);

  await page.goBack();
  await expect(yearField(page)).toHaveText(String(LAST_COMPLETE));
  await expect(context(page)).toContainText(`Tax year ${LAST_COMPLETE},`);
});

test('reads an unknown year in the URL as the last complete one', async ({ page }) => {
  for (const query of ['year=soon', 'year=1066', `year=${CURRENT + 1}`, 'year=2024&year=2025']) {
    await page.goto(`/tax?${query}`);
    await expect(context(page), query).toContainText(`Tax year ${LAST_COMPLETE},`);
    await expect(yearField(page), query).toHaveText(String(LAST_COMPLETE));
  }
});

test('chooses the year with the keyboard alone', async ({ page }) => {
  await page.goto('/tax');
  await yearField(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.type(String(CURRENT));
  // The list moves to what is typed on a timer: Enter before it would choose the year it was on.
  await expect(page.getByRole('option', { name: `${CURRENT} to date` })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(`/tax?year=${CURRENT}`);
  await expect(yearField(page)).toBeFocused();
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('chooses the year through a target at least 44px tall', async ({ page }) => {
    await page.goto('/tax');
    expect(await touchHeight(yearField(page))).toBeGreaterThanOrEqual(44);
    await yearField(page).tap();
    await page.getByRole('option', { name: `${CURRENT} to date` }).tap();

    await expect(page).toHaveURL(`/tax?year=${CURRENT}`);
    await expect(context(page)).toContainText(`Tax year ${CURRENT} to date,`);
  });
});
