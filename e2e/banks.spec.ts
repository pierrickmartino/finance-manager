import { openEditDrawer } from './support/edit-drawer';
import { seedLogo } from './support/logos';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseOption, openAddAccount } from './support/accounts';
import { addDrawer, addInDrawer } from './support/add-drawer';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { withServices } from './support/services';

function bankListEntry(page: Page, name: string) {
  return page.getByRole('list', { name: 'Banks' }).getByRole('link', { name });
}

function addBankButton(page: Page): Locator {
  return page.getByRole('link', { name: 'Add Bank' });
}

function addBankDrawer(page: Page): Locator {
  return addDrawer(page, 'Bank');
}

/** Opens the Add drawer from the Add button, as a user does. */
async function openAddBank(page: Page): Promise<Locator> {
  await addBankButton(page).click();
  const drawer = addBankDrawer(page);
  await expect(drawer).toBeVisible();
  return drawer;
}

/** Adds a Bank through the Add drawer and waits for it in the list. */
async function addBank(page: Page, name: string): Promise<void> {
  await addInDrawer(page, '/banks?add=bank', 'Bank', { 'Bank name': name });
  await expect(bankListEntry(page, name)).toBeVisible();
}

/** Where the drawer sits once it has slid in. */
async function settledBox(drawer: Locator) {
  await drawer.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  return (await drawer.boundingBox())!;
}

const PHONE = { width: 390, height: 844 };

/** How long after it opens vaul ignores a drag on the drawer: longer than it takes to slide in. */
const VAUL_DRAG_DELAY_MS = 500;

for (const [width, viewport] of [
  ['a desktop', { width: 1280, height: 800 }],
  ['a phone', PHONE],
] as const) {
  test(`on ${width}, Add Bank sits at the right of the title row and opens the drawer from the right`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/banks');

    const title = (await page.getByRole('heading', { name: 'Banks', level: 1 }).boundingBox())!;
    const button = (await addBankButton(page).boundingBox())!;
    expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);
    expect(button.x + button.width, 'at the right edge').toBeGreaterThan(viewport.width * 0.6);
    expect(Math.abs(button.y + button.height / 2 - (title.y + title.height / 2))).toBeLessThan(
      title.height,
    );

    const drawer = await openAddBank(page);
    await expect(page).toHaveURL(/\/banks\?add=bank$/);
    const sheet = await settledBox(drawer);
    expect(Math.round(sheet.x + sheet.width), 'rests on the right edge').toBe(viewport.width);
    expect(Math.round(sheet.width), "a form's width at most").toBe(Math.min(576, viewport.width));
    expect(Math.round(sheet.height), 'as tall as the screen').toBe(viewport.height);
  });
}

test('creates a Bank from the Add drawer, announces it and selects it', async ({ page }) => {
  // The E2E database is shared by the whole run: use a name no other test creates.
  const name = `UBS ${Date.now()}`;
  await page.goto('/banks');

  const drawer = await openAddBank(page);
  await drawer.getByLabel('Bank name').fill(name);
  await drawer.getByLabel('Website (optional)').fill('ubs.com');
  await drawer.getByRole('button', { name: 'Add Bank' }).click();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: `Bank ${name} added.` })).toHaveCount(1);
  await expect(page).toHaveURL(/\/banks\?bank=[0-9a-f-]+$/);
  await expect(bankListEntry(page, name)).toHaveAttribute('aria-current', 'true');
  const detail = page.getByRole('article', { name });
  await expect(detail.getByRole('heading', { name, level: 2 })).toBeVisible();
  await expect(detail.getByText('No Accounts at this Bank yet.')).toBeVisible();

  await page.reload();
  await expect(bankListEntry(page, name)).toBeVisible();
});

test('keeps the drawer open with the reason a Bank could not be created', async ({ page }) => {
  const name = `Cler ${Date.now()}`;
  await addBank(page, name);

  await page.goto('/banks?add=bank');
  const drawer = addBankDrawer(page);
  await drawer.getByLabel('Bank name').fill(name);
  await drawer.getByRole('button', { name: 'Add Bank' }).click();

  await expect(drawer.getByText(`A Bank named "${name}" already exists`)).toHaveRole('alert');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('Bank name')).toHaveValue(name);
});

test('Esc, Cancel, the dimmed page and Back close the drawer, focus back on Add Bank', async ({
  page,
}) => {
  await page.goto('/banks');

  await openAddBank(page);
  await page.keyboard.press('Escape');
  await expect(addBankDrawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/banks$/);
  await expect(addBankButton(page)).toBeFocused();

  await (await openAddBank(page)).getByRole('button', { name: 'Cancel' }).click();
  await expect(addBankDrawer(page)).toBeHidden();
  await expect(addBankButton(page)).toBeFocused();

  await openAddBank(page);
  await page.mouse.click(10, 10);
  await expect(addBankDrawer(page)).toBeHidden();
  await expect(addBankButton(page)).toBeFocused();

  await openAddBank(page);
  await page.goBack();
  await expect(addBankDrawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/banks$/);
});

test('closing a drawer opened from Add Bank leaves no extra step for Back', async ({ page }) => {
  await page.goto('/accounts');
  await page.goto('/banks');

  await openAddBank(page);
  await page.keyboard.press('Escape');
  await expect(addBankDrawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/banks$/);
  await expect(addBankButton(page)).toBeFocused();

  await (await openAddBank(page)).getByRole('button', { name: 'Cancel' }).click();
  await expect(addBankDrawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/banks$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/accounts$/);
});

test('after a create, Back goes to the page as it was before the drawer opened', async ({
  page,
}) => {
  const name = `Valiant ${Date.now()}`;
  await page.goto('/banks');

  const drawer = await openAddBank(page);
  await drawer.getByLabel('Bank name').fill(name);
  await drawer.getByRole('button', { name: 'Add Bank' }).click();
  await expect(page).toHaveURL(/\/banks\?bank=[0-9a-f-]+$/);
  // At once: the created item leaves nothing unsaved behind to ask about.
  await page.goBack();
  await expect(page).toHaveURL(/\/banks$/);
  await expect(addBankDrawer(page)).toBeHidden();
});

test('on a phone, swiping the drawer to the right closes it', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/banks');
  const drawer = await openAddBank(page);
  const sheet = await settledBox(drawer);
  // Nothing on the page says when a drag counts, so wait the delay out.
  await page.waitForTimeout(VAUL_DRAG_DELAY_MS);

  // Drag the drawer to the right by its title, as a finger would.
  const start = { x: sheet.x + 30, y: sheet.y + 30 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + sheet.width * 0.8, start.y, { steps: 12 });
  await page.mouse.up();

  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/banks$/);
});

test('asks "Discard unsaved changes?" before closing a started form', async ({ page }) => {
  await page.goto('/banks');
  const drawer = await openAddBank(page);
  await drawer.getByLabel('Bank name').fill('Half typed');

  const asked: string[] = [];
  page.once('dialog', (dialog) => {
    asked.push(dialog.message());
    return dialog.dismiss();
  });
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => asked).toEqual(['Discard unsaved changes?']);
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('Bank name')).toHaveValue('Half typed');

  page.once('dialog', (dialog) => dialog.accept());
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(addBankButton(page)).toBeFocused();
});

test('a link opens the drawer directly, and closing keeps the other parameters', async ({
  page,
}) => {
  const name = `Raiffeisen ${Date.now()}`;
  await addBank(page, name);
  const bankUrl = page.url();
  const bankId = new URL(bankUrl).searchParams.get('bank')!;

  await page.goto(`/banks?bank=${bankId}&add=bank`);
  await expect(addBankDrawer(page)).toBeVisible();

  await addBankDrawer(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(addBankDrawer(page)).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/banks\\?bank=${bankId}$`));
  await expect(bankListEntry(page, name)).toHaveAttribute('aria-current', 'true');
  await expect(addBankButton(page)).toBeFocused();

  await addBankButton(page).click();
  await expect(page).toHaveURL(new RegExp(`/banks\\?bank=${bankId}&add=bank$`));
});

test('an unknown kind in the link opens nothing', async ({ page }) => {
  await page.goto('/banks?add=spaceship');
  await expect(page.getByRole('heading', { name: 'Banks', level: 1 })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('with no Bank yet, the page says so beside Add Bank and opens no form', async ({ page }) => {
  // The E2E database is shared: set every Bank aside, as `setAsideTransactions` does, then put
  // them back whatever happens.
  await withServices((ctx) =>
    ctx.db.query(
      `BEGIN;
       ALTER TABLE bank RENAME TO bank_set_aside;
       CREATE TABLE bank (LIKE bank_set_aside INCLUDING ALL);
       COMMIT;`,
    ),
  );
  try {
    await page.goto('/banks');
    await expect(page.getByText('No Banks yet.')).toBeVisible();
    await expect(addBankButton(page)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByLabel('Bank name')).toHaveCount(0);
  } finally {
    await withServices((ctx) =>
      ctx.db.query(
        `BEGIN;
         DROP TABLE bank;
         ALTER TABLE bank_set_aside RENAME TO bank;
         COMMIT;`,
      ),
    );
  }
});

test("saves a Bank's name and website from its Edit drawer, the Bank staying open", async ({
  page,
}) => {
  const name = `PostFinance ${Date.now()}`;
  // Stored before it is asked for, so the app never fetches from the real site.
  await seedLogo('postfinance.ch', 'png');
  await addBank(page, name);

  const detail = page.getByRole('article', { name });
  const edit = await openEditDrawer(page, detail, 'Bank');
  await expect(edit.getByLabel('Bank name')).toHaveValue(name);
  await page.keyboard.press('Escape');
  await expect(edit).toBeHidden();
  await expect(detail).toBeVisible();

  const renamed = `${name} AG`;
  await openEditDrawer(page, detail, 'Bank');
  await edit.getByLabel('Bank name').fill(renamed);
  await edit.getByLabel('Website (optional)').fill('postfinance.ch');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  const renamedDetail = page.getByRole('article', { name: renamed });
  await expect(renamedDetail).toBeVisible();
  await expect(bankListEntry(page, renamed).locator('img')).toHaveAttribute(
    'src',
    '/api/logos/postfinance.ch',
  );

  await page.reload();
  await openEditDrawer(page, renamedDetail, 'Bank');
  await expect(edit.getByLabel('Website (optional)')).toHaveValue('postfinance.ch');
});

test("lists a Bank's Accounts with their balances and its CHF total", async ({ page }) => {
  const name = `BCGE ${Date.now()}`;
  await addBank(page, name);

  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), name);
  await form.getByLabel('Account name').fill('Savings');
  await chooseOption(form.getByLabel('Kind'), 'Savings');
  await form.getByLabel('Opening balance').fill("1'250.50");
  await form.getByRole('button', { name: 'Add Account' }).click();
  await expect(page).toHaveURL(/account=(?!new)/);

  await page.goto('/banks');
  await bankListEntry(page, name).click();
  const detail = page.getByRole('article', { name });
  const savings = detail.getByRole('listitem').filter({ hasText: 'Savings' });
  await expect(savings).toContainText("CHF 1'250.50");
  await expect(bankListEntry(page, name)).toContainText('1 Account');
  await expect(bankListEntry(page, name)).toContainText("CHF 1'250.50");

  await savings.getByRole('link', { name: 'Savings' }).click();
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]{36}$/);
});

/** A Bank holding CHF 900 and owing a CHF 5'000 loan, opened on no page yet. */
async function seedBankWithLoan(name: string) {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name });
    const account = (input: { name: string; kind: string; openingBalanceMinor: number }) =>
      createAccount(ctx, { bankId: bank.id, currency: 'CHF', ...input } as Parameters<
        typeof createAccount
      >[1]);
    const current = await account({
      name: 'Private',
      kind: 'current',
      openingBalanceMinor: 90_000,
    });
    const loan = await account({ name: 'House', kind: 'loan', openingBalanceMinor: -500_000 });
    return { bank, current, loan };
  });
}

test('no Bank is open at first; one opens in place, and Back, a second click and Escape close it', async ({
  page,
}) => {
  const name = `Skyline ${Date.now()}`;
  const { bank } = await seedBankWithLoan(name);
  const entry = bankListEntry(page, name);
  const detail = page.getByRole('article', { name });

  await page.goto('/banks');
  await expect(entry).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);

  await entry.click();
  await expect(detail).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/banks\\?bank=${bank.id}$`));
  await page.goBack();
  await expect(detail).toHaveCount(0);

  await entry.click();
  await expect(detail).toBeVisible();
  await entry.click();
  await expect(detail).toHaveCount(0);
  await expect(page).toHaveURL(/\/banks$/);

  await entry.press('Enter');
  await expect(detail).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  await expect(entry).toBeFocused();
});

test('a loan is drawn only once asked for', async ({ page }) => {
  const name = `Lender ${Date.now()}`;
  const { bank, current, loan } = await seedBankWithLoan(name);
  await page.goto(`/banks?bank=${bank.id}`);
  const block = (accountId: string) => page.locator(`[data-block="${accountId}"]`);

  await expect(block(current.id)).toHaveCount(1);
  await expect(block(loan.id)).toHaveCount(0);
  await expect(page.getByText(', not drawn')).toBeVisible();

  const toggle = page.getByRole('button', { name: 'Draw loans' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(block(loan.id)).toHaveCount(1);
});

test('on a phone, the open Bank reads under the skyline and the page never scrolls sideways', async ({
  page,
}) => {
  const name = `Pocket ${Date.now()}`;
  const { bank } = await seedBankWithLoan(name);
  await page.setViewportSize(PHONE);
  await page.goto(`/banks?bank=${bank.id}`);

  const detail = page.getByRole('article', { name });
  await expect(detail).toHaveCount(1);
  await expect(bankListEntry(page, name)).toBeInViewport();
  await expect
    .poll(async () => {
      const list = (await page.getByRole('list', { name: 'Banks' }).boundingBox())!;
      return (await detail.boundingBox())!.y >= list.y + list.height;
    })
    .toBe(true);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
