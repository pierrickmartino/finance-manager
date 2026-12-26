import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { createTaxGroup, markCategory } from '../src/server/services/tax';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { taxExportHref } from '../src/lib/tax/links';
import { defaultTaxYear } from '../src/lib/tax/year';
import { SIGNED_OUT } from './support/auth';
import { withServices } from './support/services';

/** Downloading the Tax file as a CSV (spec #541). */

const YEAR = defaultTaxYear(swissToday());

test('downloads the Tax year shown as CSV', async ({ page }) => {
  // The E2E database is shared, so only this test's own Tax group is read.
  const suffix = Date.now();
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Export tax bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name: `Export main ${suffix}`,
      kind: 'current',
      currency: 'CHF',
      openingBalanceMinor: 0,
    });
    const group = await createCategoryGroup(ctx, { name: `Costs ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: `Dentist ${suffix}` });
    const taxGroup = await createTaxGroup(ctx, { name: `Export health ${suffix}` });
    await markCategory(ctx, category.id, { taxGroupId: taxGroup.id });
    const { id } = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: `${YEAR}-06-15`,
      amountMinor: -300_05,
      description: '=Check-up',
    });
    await editClassification(ctx, id, { categoryId: category.id });
  });

  await page.goto('/tax');
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export CSV' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`tax-file-${YEAR}.csv`);
  const text = await readFile(await download.path(), 'utf8');

  expect(text.startsWith('\uFEFFSection;Tax group;')).toBe(true);
  const lines = text.split('\r\n');
  expect(lines.filter((line) => line.includes(`Export health ${suffix}`))).toEqual([
    `Tax groups;Export health ${suffix};;;Dentist ${suffix};Export main ${suffix};${YEAR}-06-15;'=Check-up;-300.05;CHF;1;-300.05`,
  ]);
  expect(lines[lines.indexOf('What is incomplete') - 1]).toBe('');

  // The year chosen on the page is the one downloaded
  await page.goto(`/tax?year=${YEAR + 1}`);
  const downloadingCurrent = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export CSV' }).click();
  expect((await downloadingCurrent).suggestedFilename()).toBe(`tax-file-${YEAR + 1}-to-date.csv`);
});

test('refuses a year that is not offered', async ({ request }) => {
  for (const query of ['', '?year=abc', `?year=${YEAR + 2}`, `?year=${YEAR}&year=${YEAR}`]) {
    const response = await request.get(`/api/tax/export${query}`);
    expect(response.status(), query).toBe(400);
  }
});

test('refuses the download without a valid session', async ({ playwright, baseURL }) => {
  const anonymous = await playwright.request.newContext({ baseURL, storageState: SIGNED_OUT });
  expect((await anonymous.get(taxExportHref(YEAR))).status()).toBe(401);
  await anonymous.dispose();

  const forged = await playwright.request.newContext({
    baseURL,
    storageState: SIGNED_OUT,
    extraHTTPHeaders: { cookie: 'fm_session=not-a-real-session' },
  });
  const badCookie = await forged.get(taxExportHref(YEAR), { maxRedirects: 0 });
  expect(badCookie.status()).toBe(401);
  expect(await badCookie.text()).not.toContain('Section;');
  await forged.dispose();
});
