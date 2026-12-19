import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  backToList,
  chooseCategory,
  detailShown,
  importUbsAccount,
  listAccount,
  listShown,
  openMoreFilters,
  openTransaction,
  PHONE,
  transactionDrawer,
  WIDE,
} from './support/transactions';
import { viewTransitionMotionDuring } from './support/view-transitions';
import { openAccountManage, openNewAccountForm } from './support/accounts';
import { addCategory, addExpenseCategory } from './support/categories';

test('searches imported Transactions and opens one with its bank fields and History', async ({
  page,
}) => {
  // The E2E database is shared by the whole run (other tests import the same file), so every
  // search below is narrowed to this test's own Account.
  const accountName = await importUbsAccount(page, 'Transactions');

  // The Account's Transactions, newest first
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Transactions', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  const search = await openMoreFilters(page);
  await search.getByLabel('Account', { exact: true }).selectOption({ label: accountName });
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('14 Transactions')).toBeVisible();
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(14);
  await expect(rows.first()).toContainText('31.10.2025');

  // Text ignores case and accents; amounts are typed in the user's number format
  await search.getByLabel('Search').fill('TELECOM exemple');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('-64.90');
  // Nothing opens until a row is picked
  await expect(transactionDrawer(page)).toHaveCount(0);

  await openMoreFilters(page);
  await search.getByLabel('Search').fill('');
  // Amounts are sizes; the direction says money in or out
  await search.getByLabel('Direction').selectOption('Money out');
  await search.getByLabel('Amount from').fill("1'000.00");
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByText('2 Transactions')).toBeVisible();

  await openMoreFilters(page);
  await search.getByLabel('Direction').selectOption('Both');
  await search.getByLabel('Amount from').fill('');
  await search.getByLabel('Amount to').fill('lots');
  await search.getByRole('button', { name: 'Search' }).click();
  // An amount it can't read is left out, and "More filters" opens with the field marked
  await expect(rows).toHaveCount(14);
  await expect(search.getByLabel('Amount to')).toHaveAttribute('aria-invalid', 'true');

  // Detail: bank fields read-only, the source Import, and the Transaction's History
  await search.getByLabel('Amount to').fill('');
  await search.getByLabel('Search').fill('telecom');
  await search.getByRole('button', { name: 'Search' }).click();
  const drawer = await openTransaction(page, rows.first());
  const fields = drawer.getByRole('definition');
  await expect(drawer.getByRole('heading', { name: 'From the bank' })).toBeVisible();
  // The bank's words lead, under the header; Split and Transfer wait as a row of actions
  await expect(drawer.getByText(/^Bank description · /)).toBeVisible();
  await expect(drawer.getByRole('group', { name: 'Split or link' })).toBeVisible();
  await expect(fields.filter({ hasText: 'CH2009000000087654321' })).toBeVisible();
  await expect(fields.filter({ hasText: '9930288TI0000107' })).toBeVisible();
  await expect(fields.filter({ hasText: 'Import of ubs-chf-2025-10.csv' })).toBeVisible();
  await expect(drawer.locator('dl[aria-label="Bank fields"]').getByRole('textbox')).toHaveCount(0);
  // The History is folded at the foot of the drawer, and unfolds on a click
  const historyList = drawer.getByRole('list', { name: 'Transaction History' });
  await expect(historyList).toBeHidden();
  await drawer.getByText(/^History \(\d+\)$/).click();
  const history = historyList.locator(':scope > li');
  await expect(history.filter({ hasText: 'amountMinor' })).toContainText('import');
  await expect(history.filter({ hasText: 'bankReference' })).toContainText('9930288TI0000107');

  // Its own page has two columns: what to do with it on the left, what is known on the right
  await drawer.getByRole('link', { name: 'Full page ↗' }).click();
  await detailShown(page);
  const edits = page.getByRole('complementary', { name: 'Classify and link' });
  await expect(edits.getByRole('heading', { name: 'Classification' })).toBeVisible();
  await expect(edits.getByRole('heading', { name: 'Transfer' })).toBeVisible();
});

test.describe('the Transaction drawer', () => {
  test('opens a row over the list, steps through it, and closes back to the row', async ({
    page,
  }) => {
    const accountName = await importUbsAccount(page, 'Drawer');
    await page.setViewportSize(WIDE);
    const rows = await listAccount(page, accountName);
    const second = await rows.nth(1).getByRole('link').innerText();
    const third = await rows.nth(2).getByRole('link').innerText();

    // The list stays where it is, behind the drawer; the URL says which Transaction is open
    const drawer = await openTransaction(page, rows.nth(1));
    await expect(page).toHaveURL(/\/transactions\?.*selected=/);
    await expect(drawer.getByRole('heading', { level: 1 })).toHaveText(second);
    await expect(rows).toHaveCount(14);
    const stepper = drawer.getByRole('navigation', { name: 'Transactions list' });
    await expect(stepper.getByText('2 of 14', { exact: true })).toBeVisible();

    // j and k step through the list without closing it; a reload keeps it open
    await page.keyboard.press('j');
    await expect(stepper.getByText('3 of 14', { exact: true })).toBeVisible();
    await expect(drawer.getByRole('heading', { level: 1 })).toHaveText(third);
    await expect(rows.nth(2).getByRole('link')).toHaveAttribute('aria-current', 'true');
    await page.reload();
    await expect(stepper.getByText('3 of 14', { exact: true })).toBeVisible();
    await page.keyboard.press('k');
    await expect(stepper.getByText('2 of 14', { exact: true })).toBeVisible();

    // Esc closes it, back to the row that opened it
    await page.keyboard.press('Escape');
    await expect(transactionDrawer(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/selected=/);
    await expect(rows.nth(1).getByRole('link')).toBeFocused();

    // So does a click on the dimmed list beside it, and its Close button
    await openTransaction(page, rows.nth(3));
    await page.mouse.click(10, 400);
    await expect(transactionDrawer(page)).toHaveCount(0);
    await openTransaction(page, rows.nth(3));
    await transactionDrawer(page).getByRole('link', { name: /Close/ }).click();
    await expect(transactionDrawer(page)).toHaveCount(0);
  });

  test('saves in place, and asks before discarding unsaved edits', async ({ page }) => {
    const accountName = await importUbsAccount(page, 'Drawer edits');
    await page.setViewportSize(WIDE);
    const rows = await listAccount(page, accountName);
    const drawer = await openTransaction(page, rows.first());
    const notes = drawer.getByRole('form', { name: 'Classification' }).getByLabel('Notes');

    // An unsaved edit: Esc and j ask first; staying keeps the edit and the drawer
    await notes.fill('Not yet saved');
    for (const key of ['Escape', 'j']) {
      const asked = new Promise<string>((resolve) =>
        page.once('dialog', (dialog) => {
          const message = dialog.message();
          void dialog.dismiss().then(() => resolve(message));
        }),
      );
      await notes.blur();
      await page.keyboard.press(key);
      expect(await asked).toBe('Discard unsaved changes?');
      await expect(notes).toHaveValue('Not yet saved');
    }

    // Saved, it stays open on the same Transaction, and the list behind follows
    const tag = `Drawer ${Date.now()}`;
    await drawer.getByRole('form', { name: 'Classification' }).getByLabel('Tags').fill(tag);
    await drawer.getByRole('button', { name: 'Save classification' }).click();
    await expect(drawer.getByRole('list', { name: 'Locked fields' })).toContainText('Notes');
    await expect(page).toHaveURL(/selected=/);
    await expect(rows.first()).toContainText(`#${tag}`);
    await page.keyboard.press('Escape');
    await expect(transactionDrawer(page)).toHaveCount(0);
  });

  test('takes the whole width of a phone', async ({ page }) => {
    const accountName = await importUbsAccount(page, 'Drawer phone');
    await page.setViewportSize(PHONE);
    const rows = await listAccount(page, accountName);
    const drawer = await openTransaction(page, rows.first());

    const box = await drawer.boundingBox();
    expect(box?.width).toBeCloseTo(PHONE.width, 0);
    await expect(drawer.getByRole('form', { name: 'Classification' })).toBeInViewport();
  });
});

test.describe('the Transaction drawer morphs into its Transaction detail', () => {
  test('opening the drawer is instant; "Full page" expands its header into the detail and back', async ({
    page,
  }) => {
    const accountName = await importUbsAccount(page, 'Morph');
    await page.setViewportSize(WIDE);
    const rows = await listAccount(page, accountName);

    let drawer = transactionDrawer(page);
    const opening = await viewTransitionMotionDuring(page, async () => {
      drawer = await openTransaction(page, rows.nth(1));
    });
    expect(opening).toEqual([]);

    const expanding = await viewTransitionMotionDuring(page, async () => {
      await drawer.getByRole('link', { name: 'Full page ↗' }).click();
      await detailShown(page);
    });
    expect(expanding.length).toBeGreaterThan(0);

    // Back to the list, with the drawer open on it again
    const back = await viewTransitionMotionDuring(page, async () => {
      await backToList(page);
      await listShown(rows);
      await expect(drawer.getByRole('heading', { name: 'Classification' })).toBeVisible();
    });
    expect(back.length).toBeGreaterThan(0);

    const stepping = await viewTransitionMotionDuring(page, async () => {
      await page.keyboard.press('j');
      await expect(rows.nth(2).getByRole('link')).toHaveAttribute('aria-current', 'true');
    });
    expect(stepping).toEqual([]);
  });

  test('under reduced motion, "Full page" and going back swap instantly', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const accountName = await importUbsAccount(page, 'Morph reduced');
    await page.setViewportSize(WIDE);
    const rows = await listAccount(page, accountName);
    const drawer = await openTransaction(page, rows.first());

    const motion = await viewTransitionMotionDuring(page, async () => {
      await drawer.getByRole('link', { name: 'Full page ↗' }).click();
      await detailShown(page);
      await backToList(page);
      await listShown(rows);
    });
    expect(motion).toEqual([]);
  });

  test('a Transaction is never named twice at once', async ({ page }) => {
    test.skip(
      process.env.E2E_SERVER !== 'dev',
      'React reports two mounted <ViewTransition>s sharing a name only in development builds: run with `pnpm test:e2e:dev`',
    );
    const warnings = duplicateNameWarnings(page);
    const accountName = await importUbsAccount(page, 'Morph names');
    await page.setViewportSize(WIDE);
    const rows = await listAccount(page, accountName);

    const drawer = await openTransaction(page, rows.nth(1));
    await page.keyboard.press('j');
    await expect(rows.nth(2).getByRole('link')).toHaveAttribute('aria-current', 'true');
    await drawer.getByRole('link', { name: 'Full page ↗' }).click();
    await detailShown(page);
    await backToList(page);
    await listShown(rows);

    expect(warnings).toEqual([]);
  });
});

/**
 * Collects React's warning that two mounted `<ViewTransition>`s share a name. React prints it
 * only in development builds (`E2E_SERVER=dev`); a production build never reports one.
 */
function duplicateNameWarnings(page: Page): string[] {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('with the same name mounted at the same time')) {
      warnings.push(message.text());
    }
  });
  return warnings;
}

test('narrows the list with a date preset and widens it again by a filter chip', async ({
  page,
}) => {
  const accountName = await importUbsAccount(page, 'Toolbar');
  const rows = await listAccount(page, accountName);
  const search = page.getByRole('form', { name: 'Search Transactions' });

  // The active filter shows as a chip; "More filters" counts it
  await expect(search.getByRole('link', { name: `Remove filter ${accountName}` })).toBeVisible();
  await expect(search.getByText('More filters · 1')).toBeVisible();

  // A preset sets both dates and keeps the Account: the file is from October 2025, so a
  // span that ends today but starts this year holds none of it
  const dates = search.getByRole('group', { name: 'Dates' });
  await dates.getByRole('link', { name: 'This year' }).click();
  await expect(dates.getByRole('link', { name: 'This year' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(page).toHaveURL(/from=\d{4}-01-01&to=\d{4}-12-31/);
  // The lit pill is the dates' one mark: no chip for them, and "More filters" doesn't count them
  await expect(search.getByRole('link', { name: /^Remove filter \d/ })).toHaveCount(0);
  await expect(search.getByText('More filters · 1')).toBeVisible();

  // All time drops the dates; the Account's chip still narrows to its 14
  await dates.getByRole('link', { name: 'All time' }).click();
  await expect(rows).toHaveCount(14);
  await expect(page).not.toHaveURL(/from=/);

  // Removing the Account's chip leaves no filter, so no chips row
  await search.getByRole('link', { name: `Remove filter ${accountName}` }).click();
  await expect(page).not.toHaveURL(/accountId=/);
  await expect(search.getByText('Filtered by')).toBeHidden();
});

test('an amount it cannot read keeps the list and is marked on its field; Escape returns to the toggle', async ({
  page,
}) => {
  const accountName = await importUbsAccount(page, 'Bad amount');
  const rows = await listAccount(page, accountName);
  const accountId = new URL(page.url()).searchParams.get('accountId')!;

  await page.goto(`/transactions?accountId=${accountId}&amountMin=abc`);
  // The rest of the search still lists; the unreadable bound is left out
  await expect(rows).toHaveCount(14);
  await expect(page.getByRole('status').filter({ hasText: '14 Transactions' })).toBeVisible();

  // "More filters" opens on its own, with the field marked and the message naming it
  const search = page.getByRole('form', { name: 'Search Transactions' });
  const field = search.getByLabel('Amount from');
  await expect(field).toBeVisible();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(
    "Amount from: “abc” isn’t an amount. Type one like 1'234.50.",
  );

  // Escape closes the panel and leaves focus on its toggle
  await field.focus();
  await page.keyboard.press('Escape');
  await expect(field).toBeHidden();
  await expect(search.locator('summary')).toBeFocused();

  // The export refuses rather than leave the bound out unseen
  const response = await page.request.get(
    `/api/transactions/export?accountId=${accountId}&amountMin=abc`,
  );
  expect(response.status()).toBe(400);
});

test.describe('on a phone', () => {
  // A touch screen (a coarse pointer); the viewport turns phone-sized once the file is in.
  test.use({ hasTouch: true });

  test('rows give the name room, every checkbox takes a thumb, and More filters stays on screen', async ({
    page,
  }) => {
    const accountName = await importUbsAccount(page, 'Phone list');
    await page.setViewportSize(PHONE);
    const rows = await listAccount(page, accountName);

    // The date leaves its column for the row's meta line
    const table = page.getByRole('table', { name: 'Transactions' });
    await expect(table.getByRole('columnheader', { name: 'Date' })).toBeHidden();
    await expect(rows.first()).toContainText(/\d{2}\.\d{2}\.\d{4} · /);

    // A row's checkbox cell is at least 44px each way (ADR-0034); a tap low in it ticks that
    // row, not the next one
    const target = rows.first().locator('td').first().locator('label');
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 4);
    await expect(rows.first().getByRole('checkbox')).toBeChecked();
    await expect(rows.nth(1).getByRole('checkbox')).not.toBeChecked();

    // More filters spans the toolbar instead of hanging off the screen's left edge
    const search = await openMoreFilters(page);
    await expect(search.getByLabel('From', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(search.getByLabel('To', { exact: true })).toBeInViewport({ ratio: 1 });
    const panel = (await search.locator('details[open] > div').boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(PHONE.width);
  });
});

test('a one-Account list names no Account and no "Manual", and shows a Payee row’s bank text', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: the list is filtered to this test's Account.
  const suffix = Date.now();
  const bankName = `Rows bank ${suffix}`;
  const accountName = `Rows current ${suffix}`;
  const payee = `Netflix ${suffix}`;
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(bankName);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: bankName })).toBeVisible();
  const form = await openNewAccountForm(page);
  await form.getByLabel('Bank').selectOption({ label: bankName });
  await form.getByLabel('Account name').fill(accountName);
  await form.getByLabel('Opening balance').fill('1000');
  await form.getByLabel('Opening date').fill('2025-01-01');
  await form.getByRole('button', { name: 'Add Account' }).click();
  await openAccountManage(page, accountName);

  // Two Manual transactions: one will get a Payee, one keeps the bank's text as its name
  const entry = page.getByRole('region', { name: 'Manual transactions' });
  const manual: [date: string, description: string][] = [
    ['2025-03-01', 'PAYPAL *NETFLIX 4029357733'],
    ['2025-03-02', 'TWINT PAYMENT 0791234567'],
  ];
  for (const [date, description] of manual) {
    await entry.getByLabel('Date').fill(date);
    await entry.getByLabel('Amount (CHF)').fill('-15.90');
    await entry.getByLabel('Description').fill(description);
    await entry.getByLabel('Description').press('Enter');
    await expect(entry.getByRole('status')).toContainText(description);
  }

  const rows = await listAccountRows(page, accountName, 2);
  await openTransaction(page, rows.filter({ hasText: 'PAYPAL *NETFLIX' }));
  const classification = page.getByRole('form', { name: 'Classification' });
  await classification.getByLabel('Payee').fill(payee);
  await classification.getByRole('button', { name: 'Save classification' }).click();

  // The row goes by its Payee, and the bank's text follows its Category
  const named = rows.filter({ hasText: payee });
  await expect(named.getByRole('link', { name: payee })).toBeVisible();
  await expect(named.getByTestId('row-description')).toHaveText('· PAYPAL *NETFLIX 4029357733');
  // A row without a Payee shows its text once, as its name
  const twint = rows.filter({ hasText: 'TWINT PAYMENT' });
  await expect(twint.getByTestId('row-description')).toHaveCount(0);
  // The list holds one Account, so no row names it; no row says "Manual"
  const table = page.getByRole('table', { name: 'Transactions' });
  await expect(table).not.toContainText(accountName);
  await expect(table).not.toContainText('Manual');
});

/** Lists the Account's Transactions and returns their rows, once there are `count`. */
async function listAccountRows(page: Page, accountName: string, count: number): Promise<Locator> {
  await page.goto('/transactions');
  const search = await openMoreFilters(page);
  await search.getByLabel('Account', { exact: true }).selectOption({ label: accountName });
  await search.getByRole('button', { name: 'Search' }).click();
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(count);
  await page.waitForLoadState('networkidle');
  return rows;
}

test('walks the list from the keyboard, past a skip link, and filters dates as the app writes them', async ({
  page,
}) => {
  const accountName = await importUbsAccount(page, 'Keys');
  const rows = await listAccount(page, accountName);
  const links = rows.locator('[data-transaction-row]');

  // The first Tab offers to skip the navigation
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();

  // The rows are one Tab stop; the keys walk them and x ticks one
  await links.first().focus();
  await page.keyboard.press('j');
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('k');
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press('x');
  await expect(rows.nth(1).getByRole('checkbox')).toBeChecked();
  await expect(links.first()).toHaveAttribute('tabindex', '-1');
  await expect(rows.first().getByRole('checkbox')).toHaveAttribute('tabindex', '-1');

  // A date is typed in the user's format and lands in the URL as an ISO date
  const search = await openMoreFilters(page);
  const from = search.getByLabel('From', { exact: true });
  await expect(from).toHaveAttribute('placeholder', 'dd.mm.yyyy');
  await from.fill('15.10.2025');
  await search.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/from=2025-10-15/);
  await expect(search.getByRole('link', { name: 'Remove filter From 15.10.2025' })).toBeVisible();
});

test('picks a date on a calendar, by keyboard or by pointer, and Escape closes only the calendar', async ({
  page,
}) => {
  await page.goto('/transactions');
  const search = await openMoreFilters(page);
  const from = search.getByLabel('From', { exact: true });
  await from.fill('15.10.2025');

  // The calendar opens on the typed date's month, the typed day chosen and focused
  await search.getByRole('button', { name: 'From on a calendar' }).click();
  const calendar = page.getByRole('dialog', { name: 'From on a calendar' });
  await expect(calendar).toBeVisible();
  await expect(calendar.getByText('October 2025')).toBeVisible();
  const typedDay = calendar.getByRole('button', { name: /October 15th, 2025/ });
  await expect(typedDay).toBeFocused();

  // The arrows walk the days and Enter picks one: the field shows it, focus goes back
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(calendar).toBeHidden();
  await expect(from).toHaveValue('16.10.2025');
  await expect(search.getByRole('button', { name: 'From on a calendar' })).toBeFocused();

  // Escape closes the calendar alone: the filters stay open and the date unchanged
  await search.getByRole('button', { name: 'From on a calendar' }).click();
  await expect(calendar).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await expect(from).toBeVisible();
  await expect(from).toHaveValue('16.10.2025');

  // A day clicked fills the field, and the filters still stay open
  await search.getByRole('button', { name: 'To on a calendar' }).click();
  const toCalendar = page.getByRole('dialog', { name: 'To on a calendar' });
  await toCalendar.getByRole('button', { name: 'Go to the Previous Month' }).click();
  const firstDay = toCalendar.locator('[role="gridcell"]:not([data-outside]) button').first();
  await firstDay.click();
  await expect(toCalendar).toBeHidden();
  const to = search.getByLabel('To', { exact: true });
  await expect(to).toHaveValue(/^01\.\d\d\.\d{4}$/);

  // The field still submits the ISO date
  await to.fill('31.10.2025');
  await search.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/from=2025-10-16/);
  await expect(page).toHaveURL(/to=2025-10-31/);
});

test('suggests a Payee, picks a Category by searching, and saves and goes to the next', async ({
  page,
}) => {
  const suffix = Date.now();
  const groupName = `Group ${suffix}`;
  const categoryName = `Keyed ${suffix}`;
  const otherName = `Keyed too ${suffix}`;
  await page.goto('/categories');
  await addExpenseCategory(page, groupName, categoryName);
  await addCategory(page, groupName, otherName);
  const accountName = await importUbsAccount(page, 'Suggest');
  const rows = await listAccount(page, accountName);
  const drawer = await openTransaction(page, rows.first());
  const form = drawer.getByRole('form', { name: 'Classification' });

  // Nothing like it is classified yet: the bank's name is offered as its Payee
  await form.getByRole('button', { name: /^Use / }).click();
  await expect(form.getByLabel('Payee', { exact: true })).not.toHaveValue('');

  // The Category field is a combobox: its list is grouped by Category group, Unclassified first
  const field = form.getByLabel(/^Category/);
  await expect(field).toHaveRole('combobox');
  await field.click();
  const picker = form.getByRole('dialog', { name: 'Choose a Category' });
  const search = picker.getByRole('combobox', { name: 'Find a Category' });
  await expect(search).toBeFocused();
  const list = picker.getByRole('listbox');
  await expect(list.getByRole('option').first()).toHaveText('Unclassified');
  await expect(list.getByRole('group', { name: groupName }).getByRole('option')).toHaveText([
    categoryName,
    otherName,
  ]);

  // Typing narrows the list as it goes; Escape closes only the picker, back on the field
  await search.fill(`too ${suffix}`);
  await expect(list.getByRole('option')).toHaveText([otherName]);
  await search.fill(String(suffix));
  await expect(list.getByRole('option')).toHaveText([categoryName, otherName]);
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(drawer).toBeVisible();
  await expect(field).toBeFocused();

  // The arrow keys walk the matches and Enter takes the one reached
  await page.keyboard.press('Enter');
  await search.fill(String(suffix));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(picker).toBeHidden();
  await expect(field).toHaveText(otherName);
  await expect(field).toBeFocused();

  // Enter alone takes the first match; Unclassified clears the field
  await field.click();
  await search.fill(String(suffix));
  await page.keyboard.press('Enter');
  await expect(field).toHaveText(categoryName);
  await field.click();
  await list.getByRole('option', { name: 'Unclassified' }).click();
  await expect(field).toHaveText('Unclassified');
  await field.click();
  await search.fill('no such Category');
  await expect(picker.getByText('No Category matches.')).toBeVisible();
  await page.keyboard.press('Escape');
  await chooseCategory(form, categoryName);

  // Save and next saves, then opens the next Transaction of the list
  await form.getByRole('button', { name: /^Save and next/ }).click();
  await expect(drawer.getByText('2 of 14', { exact: true })).toBeVisible();
  await expect(rows.first()).toContainText(categoryName);
});
