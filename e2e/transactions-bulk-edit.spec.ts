import { expect, test, type Locator, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { bulkEditClassification } from '../src/server/services/transactions/bulk-edit';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { splitTransaction } from '../src/server/services/transactions/split';
import { breakpointPx } from '../src/lib/breakpoints';
import { withServices } from './support/services';

/** A wide screen (Tailwind's `xl`). */
const WIDE = { width: breakpointPx('xl'), height: 800 };
/** A phone: one column, the dock across the bottom of the screen. */
const PHONE = { width: 390, height: 844 };

/** One more than a page of the list (50 rows), so there is a second page. */
const SEEDED = 52;

const itemName = (n: number, suffix: number) => `Item ${String(n).padStart(2, '0')} ${suffix}`;

/**
 * An Account with 52 manual Transactions, "Item 01" oldest to "Item 52" newest (one per day),
 * so the list shows Item 52 first. Item 50 is split; Item 51 has the Tag "Trip".
 */
async function seedAccount(suffix: number) {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Bulk bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Bulk account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2024-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Food ${suffix}`, type: 'expense' });
    const groceries = await createCategory(ctx, { groupId: group.id, name: `Groceries ${suffix}` });
    const ids = new Map<number, string>();
    for (let n = 1; n <= SEEDED; n += 1) {
      const day = new Date(Date.UTC(2025, 0, n)).toISOString().slice(0, 10);
      const created = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: day,
        amountMinor: -n * 100,
        description: itemName(n, suffix),
      });
      ids.set(n, created.id);
    }
    await splitTransaction(ctx, ids.get(50)!, [
      { amountMinor: -30_00, categoryId: groceries.id },
      { amountMinor: -20_00, categoryId: groceries.id },
    ]);
    await bulkEditClassification(ctx, {
      transactionIds: [ids.get(51)!],
      changes: { addTagNames: [`Trip ${suffix}`] },
    });
    return { accountId: account.id, groceriesName: groceries.name };
  });
}

test('selects Transactions on the list and bulk edits them from the dock', async ({ page }) => {
  // The E2E database is shared by the whole run: every name below is unique to this test.
  const suffix = Date.now();
  const { accountId, groceriesName } = await seedAccount(suffix);
  const item = (n: number) => itemName(n, suffix);

  await page.setViewportSize(WIDE);
  await page.goto(`/transactions?accountId=${accountId}`);
  await expect(page.getByText(`${SEEDED} Transactions`)).toBeVisible();
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(50);
  await expect(rows.first()).toContainText(item(52));
  await page.waitForLoadState('networkidle');
  const row = (n: number) => rows.filter({ hasText: item(n) });
  const checkbox = (n: number) => row(n).getByRole('checkbox');
  const bar = page.getByRole('region', { name: 'Bulk edit' });
  const header = page.getByRole('checkbox', { name: 'Select every Transaction on this page' });

  // Tick a row, then shift-click a range from it; ticking never changes the URL
  const listUrl = page.url();
  await checkbox(52).check();
  await expect(bar).toContainText('1 selected');
  await checkbox(49).click({ modifiers: ['Shift'] });
  await expect(bar).toContainText('4 selected');
  for (const n of [52, 51, 50, 49]) await expect(checkbox(n)).toBeChecked();
  await expect(checkbox(48)).not.toBeChecked();
  await expect(header).toBeChecked({ indeterminate: true });
  expect(page.url()).toBe(listUrl);

  // Set Category: one click in the picker applies; the split row is left out
  await bar.getByRole('button', { name: 'Category' }).click();
  const categories = bar.getByRole('dialog', { name: 'Set Category' });
  await categories.getByLabel('Find a Category').fill(groceriesName);
  await categories.getByRole('option', { name: groceriesName, exact: true }).click();
  await expect(bar.getByRole('status')).toHaveText(
    `Set ${groceriesName}: 3 Transactions changed · 1 split or Transfer left out.`,
  );
  for (const n of [52, 51, 49]) await expect(row(n)).toContainText(groceriesName);
  await expect(row(50)).toContainText('Split (2)');
  // The selection clears after an edit
  await expect(checkbox(52)).not.toBeChecked();
  await expect(header).not.toBeChecked();

  // Tags: a new Tag joins the ones each Transaction has
  const tagPicker = bar.getByRole('dialog', { name: 'Add or remove Tags' });
  const tagBox = (name: string) =>
    tagPicker.getByRole('checkbox', { name: new RegExp(`#${name}`) });
  await checkbox(52).check();
  await checkbox(51).check();
  await bar.getByRole('button', { name: 'Tags' }).click();
  await tagPicker.getByLabel('Find or create a Tag').fill(`Vacation ${suffix}`);
  await tagPicker.getByRole('button', { name: `Add new Tag #Vacation ${suffix}` }).click();
  await expect(bar.getByRole('status')).toHaveText(
    `Added Vacation ${suffix}: 2 Transactions changed.`,
  );
  await expect(row(51)).toContainText(`#Trip ${suffix}`);
  await expect(row(51)).toContainText(`#Vacation ${suffix}`);
  await expect(row(52)).toContainText(`#Vacation ${suffix}`);

  // A Tag some of the selection carries is mixed, and can be removed from those
  await checkbox(52).check();
  await checkbox(51).check();
  await page.keyboard.press('t');
  await tagPicker.getByLabel('Find or create a Tag').fill(`${suffix}`);
  await expect(tagBox(`Trip ${suffix}`)).toHaveAttribute('aria-checked', 'mixed');
  await expect(tagBox(`Trip ${suffix}`)).toContainText('1 of 2');
  await expect(tagBox(`Vacation ${suffix}`)).toBeChecked();
  await tagPicker
    .getByRole('button', { name: `Remove #Trip ${suffix} from the 1 that have it` })
    .click();
  await expect(bar.getByRole('status')).toHaveText(
    `Removed Trip ${suffix}: 1 Transaction changed.`,
  );
  await expect(row(51)).not.toContainText(`#Trip ${suffix}`);
  await expect(row(51)).toContainText(`#Vacation ${suffix}`);

  // Unticking a Tag every selected Transaction carries removes it from them
  await checkbox(52).check();
  await bar.getByRole('button', { name: 'Tags' }).click();
  await tagPicker.getByLabel('Find or create a Tag').fill(`Vacation ${suffix}`);
  await tagBox(`Vacation ${suffix}`).click();
  await expect(bar.getByRole('status')).toHaveText(
    `Removed Vacation ${suffix}: 1 Transaction changed.`,
  );
  await expect(row(52)).not.toContainText(`#Vacation ${suffix}`);
  await expect(row(51)).toContainText(`#Vacation ${suffix}`);

  // Set Payee by typing a new name, all from the keyboard
  await checkbox(48).focus();
  await page.keyboard.press('Space');
  await expect(bar).toContainText('1 selected');
  await page.keyboard.press('p');
  const payee = bar.getByRole('dialog', { name: 'Set Payee' }).getByLabel('Find or create a Payee');
  await expect(payee).toBeFocused();
  await page.keyboard.type(`Corner shop ${suffix}`);
  await page.keyboard.press('Enter');
  await expect(bar.getByRole('status')).toHaveText(
    `Set Corner shop ${suffix}: 1 Transaction changed.`,
  );
  // The row now goes by its Payee
  const shop = rows.filter({ hasText: `Corner shop ${suffix}` });
  await expect(shop).toContainText('-48.00');

  // A row click still opens the Transaction, now in the drawer; Esc closes it
  await row(47).getByRole('link').click();
  await expect(row(47).getByRole('link')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('dialog')).toContainText('-47.00');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The header ticks every row on the page; Clear selection unticks them
  await header.check();
  await expect(bar).toContainText('50 selected');
  await bar.getByRole('button', { name: 'Clear selection' }).click();
  await expect(header).not.toBeChecked();
  await expect(bar).toBeHidden();

  // Escape closes an open picker first, then clears the selection
  await checkbox(52).check();
  await bar.getByRole('button', { name: 'Category' }).click();
  await expect(categories).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(categories).toBeHidden();
  await expect(bar).toContainText('1 selected');
  await page.keyboard.press('Escape');
  await expect(checkbox(52)).not.toBeChecked();
  await expect(bar).toBeHidden();

  // A page change clears the selection
  await checkbox(52).check();
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Next' }).click();
  await expect(rows).toHaveCount(2);
  await expect(bar).toBeHidden();
  await expect(rows.first().getByRole('checkbox')).not.toBeChecked();

  // So does a filter change
  await rows.first().getByRole('checkbox').check();
  await expect(bar).toContainText('1 selected');
  const search = page.getByRole('form', { name: 'Search Transactions' });
  await search.getByLabel('Search').fill(item(1));
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(rows).toHaveCount(1);
  await expect(bar).toBeHidden();
  await expect(rows.first().getByRole('checkbox')).not.toBeChecked();
});

test('selects every Transaction the filter matches, across pages, and bulk edits them', async ({
  page,
}) => {
  const suffix = Date.now();
  const { accountId, groceriesName } = await seedAccount(suffix);
  const item = (n: number) => itemName(n, suffix);

  await page.setViewportSize(WIDE);
  await page.goto(`/transactions?accountId=${accountId}`);
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(50);
  await page.waitForLoadState('networkidle');
  const bar = page.getByRole('region', { name: 'Bulk edit' });
  const header = page.getByRole('checkbox', { name: 'Select every Transaction on this page' });
  const selectAll = page.getByRole('button', { name: `Select all ${SEEDED} matching this filter` });
  const onlyPage = page.getByRole('button', { name: 'Select only this page' });
  const pages = page.getByRole('navigation', { name: 'Pages' });

  // Filter on the search text too, so the scope is a filter of more than one field
  const search = page.getByRole('form', { name: 'Search Transactions' });
  await search.getByLabel('Search').fill(`${suffix}`);
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText(`${SEEDED} Transactions`)).toBeVisible();
  await expect(rows).toHaveCount(50);

  // "Select all N matching" only appears once every visible row is selected
  await rows.first().getByRole('checkbox').check();
  await expect(bar).toContainText('1 selected');
  await expect(selectAll).toBeHidden();
  await header.check();
  await expect(bar).toContainText('50 selected');

  // It selects the filter's total, and can be undone
  await selectAll.click();
  await expect(bar).toContainText(`${SEEDED} selected`);
  await onlyPage.click();
  await expect(bar).toContainText('50 selected');
  await selectAll.click();
  await expect(bar).toContainText(`${SEEDED} selected`);

  // Set Category edits every match, on every page; the split one is left out
  await bar.getByRole('button', { name: 'Category' }).click();
  const categories = bar.getByRole('dialog', { name: 'Set Category' });
  await categories.getByLabel('Find a Category').fill(groceriesName);
  await categories.getByRole('option', { name: groceriesName, exact: true }).click();
  // An edit of the whole filter names its count and waits to be confirmed
  const confirm = bar.getByRole('alertdialog', { name: 'Confirm Bulk edit' });
  await expect(confirm).toContainText(
    `Set ${groceriesName} on all ${SEEDED} Transactions matching this filter?`,
  );
  await page.keyboard.press('Escape');
  await expect(confirm).toBeHidden();
  await expect(bar).toContainText(`${SEEDED} selected`);
  await bar.getByRole('button', { name: 'Category' }).click();
  await categories.getByLabel('Find a Category').fill(groceriesName);
  await categories.getByRole('option', { name: groceriesName, exact: true }).click();
  await confirm.getByRole('button', { name: `Apply to ${SEEDED} Transactions` }).click();
  await expect(bar.getByRole('status')).toHaveText(
    `Set ${groceriesName}: ${SEEDED - 1} Transactions changed · 1 split or Transfer left out.`,
  );
  await expect(header).not.toBeChecked();
  await pages.getByRole('link', { name: 'Next' }).click();
  await expect(rows).toHaveCount(2);
  // The pages are numbered, the current one marked
  await expect(pages.getByRole('link', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  for (const n of [1, 2]) {
    await expect(rows.filter({ hasText: item(n) })).toContainText(groceriesName);
  }

  // A page change clears a "select all"
  await pages.getByRole('link', { name: 'Previous' }).click();
  await expect(rows).toHaveCount(50);
  await header.check();
  await selectAll.click();
  await expect(bar).toContainText(`${SEEDED} selected`);
  await pages.getByRole('link', { name: 'Next' }).click();
  await expect(rows).toHaveCount(2);
  await expect(bar).toBeHidden();
});

test('on a phone the dock floats at the bottom of the screen, within its width', async ({
  page,
}) => {
  const suffix = Date.now();
  const { accountId } = await seedAccount(suffix);

  await page.setViewportSize(PHONE);
  await page.goto(`/transactions?accountId=${accountId}`);
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(50);
  await page.waitForLoadState('networkidle');
  await rows.first().getByRole('checkbox').check();

  const bar = page.getByRole('region', { name: 'Bulk edit' });
  await expect(bar).toContainText('1 selected');
  await expectAtBottom(page, bar);
});

/** The dock's bottom gap: `bottom-4`. */
const DOCK_GAP_PX = 16;

async function expectAtBottom(page: Page, bar: Locator): Promise<void> {
  const box = await bar.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(Math.round(box!.y + box!.height)).toBe(viewport!.height - DOCK_GAP_PX);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width);
}
