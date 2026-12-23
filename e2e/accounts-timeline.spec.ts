import { expect, test, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { swissToday } from '../src/server/services/fx/dates';
import { accountListEntry, comparedHandle, playhead } from './support/accounts';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** The Accounts page's timeline (ADR-0053): the playhead, the compared date, one Bank alone. */

interface Seeded {
  bankName: string;
  account: string;
}

/** An Account of CHF 1'000.00 from 2024 that receives CHF 500.00 on 10 June 2025. */
async function seed(): Promise<Seeded> {
  const suffix = Date.now();
  const names = { bankName: `Timeline Bank ${suffix}`, account: `Timeline current ${suffix}` };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: names.bankName });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name: names.account,
      kind: 'current',
      currency: 'CHF',
      importFormat: null,
      openingBalanceMinor: 100_000,
      openingDate: '2024-01-01',
    });
    await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: '2025-06-10',
      amountMinor: 50_000,
      description: 'Timeline gift',
    });
  });
  return names;
}

// Once for them all: the E2E database is shared, and each Bank lengthens the lists of every page.
let seeded: Seeded;
test.beforeAll(async () => {
  seeded = await seed();
});

const valueText = (page: Page) => playhead(page).getAttribute('aria-valuetext');

test('stepping the playhead shows the balances of that day, kept in the URL and on a reload', async ({
  page,
}) => {
  const { account } = seeded;
  await page.goto('/accounts?date=2025-06-30');
  const entry = accountListEntry(page, account);
  await expect(entry).toContainText("CHF 1'500.00");
  await expect(entry).toContainText('CHF +500.00');

  await playhead(page).press('ArrowLeft');
  await expect(entry).toContainText("CHF 1'000.00");
  await expect(entry).toContainText('±0');
  await expect(page.getByRole('group', { name: 'Net worth' })).toContainText('On 31.05.2025');
  await expect(page.getByLabel('Balances on', { exact: true })).toHaveValue('31.05.2025');
  await expect(page).toHaveURL(/\/accounts\?date=2025-05-31&since=2024-06-30$/);

  await page.reload();
  await expect(playhead(page)).toHaveAttribute('aria-valuetext', '31.05.2025');
  await expect(comparedHandle(page)).toHaveAttribute('aria-valuetext', '30.06.2024');
  await expect(entry).toContainText("CHF 1'000.00");

  await page.getByRole('link', { name: 'Today' }).click();
  await expect(entry).toContainText("CHF 1'500.00");
  await expect(page).toHaveURL(/\/accounts$/);
});

test('the rows are plain text until a handle may move, so a long list stays light', async ({
  page,
}) => {
  const { account } = seeded;
  await page.goto('/accounts');
  const digits = accountListEntry(page, account).locator('[aria-hidden]');
  await expect(playhead(page)).toBeVisible();
  await expect(digits).toHaveCount(0);

  await playhead(page).focus();
  // Rolling, unless the run's shared database holds more lines than the page rolls.
  const lines = await page.locator('a[data-account-row]').count();
  if (lines <= 60) await expect(digits).not.toHaveCount(0);
  await expect(accountListEntry(page, account)).toContainText("CHF 1'500.00");
});

test('a day typed is on the timeline, whatever day of the month', async ({ page }) => {
  const { account } = seeded;
  await page.goto('/accounts');
  const show = page.getByRole('button', { name: 'Show balances' });
  await page.getByLabel('Balances on', { exact: true }).fill('2025-06-09');
  await show.click();
  await expect(playhead(page)).toHaveAttribute('aria-valuetext', '09.06.2025');
  await expect(accountListEntry(page, account)).toContainText("CHF 1'000.00");

  await page.getByLabel('Balances on', { exact: true }).fill('2025-06-10');
  await show.click();
  await expect(accountListEntry(page, account)).toContainText("CHF 1'500.00");
});

test('a picked comparison is kept by a day typed that was not on the timeline', async ({
  page,
}) => {
  await page.goto('/accounts?date=2025-06-30&since=2024-01-31');
  await page.getByLabel('Balances on', { exact: true }).fill('2025-06-12');
  await page.getByRole('button', { name: 'Show balances' }).click();
  await expect(playhead(page)).toHaveAttribute('aria-valuetext', '12.06.2025');
  await expect(comparedHandle(page)).toHaveAttribute('aria-valuetext', '31.01.2024');
});

test('both handles on one day stand there again after a reload', async ({ page }) => {
  await page.goto('/accounts?date=2025-06-30');
  await comparedHandle(page).press('End');
  await expect(page).toHaveURL(/\/accounts\?date=2025-06-30&since=2025-06-30$/);
  await page.reload();
  await expect(comparedHandle(page)).toHaveAttribute('aria-valuetext', '30.06.2025');
});

test('dragging moves the nearer handle, and the two never cross', async ({ page }) => {
  await page.goto('/accounts');
  const plot = (await page.getByTestId('accounts-timeline').boundingBox())!;
  const y = plot.y + plot.height / 2;
  const today = await valueText(page);

  await page.mouse.move(plot.x + plot.width - 2, y);
  await page.mouse.down();
  await page.mouse.move(plot.x + plot.width * 0.85, y, { steps: 5 });
  await page.mouse.up();
  expect(await valueText(page)).not.toBe(today);

  await page.mouse.click(plot.x + 2, y);
  await expect(comparedHandle(page)).toHaveAttribute('aria-valuenow', '0');
  await playhead(page).press('Home');
  await expect(playhead(page)).toHaveAttribute('aria-valuenow', '0');
  await comparedHandle(page).press('End');
  await expect(comparedHandle(page)).toHaveAttribute('aria-valuenow', '0');
});

test("a Bank's name shows it alone, its total in the page's place", async ({ page }) => {
  const { bankName } = seeded;
  await page.goto('/accounts');
  const bank = page.getByRole('button', { name: bankName });
  await bank.click();
  await expect(bank).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: bankName })).toContainText("CHF 1'500.00");
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await page.getByRole('button', { name: 'Show every Bank' }).click();
  await expect(page.getByRole('group', { name: 'Net worth' })).toBeVisible();
  await expect(bank).toHaveAttribute('aria-pressed', 'false');
});

test('Replay plays the playhead up to today', async ({ page }) => {
  await page.goto('/accounts?date=2026-10-31&since=2026-08-31');
  await page.getByRole('button', { name: 'Replay' }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replay' })).toBeVisible();
  const [year, month, day] = swissToday().split('-');
  await expect(playhead(page)).toHaveAttribute('aria-valuetext', `${day}.${month}.${year}`);
});

test('with reduced motion there is nothing to replay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/accounts');
  await expect(playhead(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replay' })).toBeHidden();
});
