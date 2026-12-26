import path from 'node:path';
import { expect, test } from '@playwright/test';
import { addExpenseCategory } from './support/categories';
import { addPayee } from './support/payees';
import { addTag } from './support/tags';
import {
  accountListEntry,
  chooseOption,
  openAccountManage,
  openAddAccount,
} from './support/accounts';

const UBS_OCTOBER = path.join(
  import.meta.dirname,
  '../test/fixtures/import/ubs/ubs-chf-2025-10.csv',
);

test('creates and orders Rules, and the import preview shows what each Rule sets', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: every name below is unique to this test, and
  // every Rule is limited to this test's Account so other tests' imports stay unclassified.
  const suffix = Date.now();
  const bankName = `Rules bank ${suffix}`;
  const accountName = `Rules account ${suffix}`;
  const accountLabel = `${bankName} · ${accountName}`;
  const groupName = `Food ${suffix}`;
  const categoryName = `Groceries ${suffix}`;
  const payeeName = `Migros ${suffix}`;
  const tagName = `card ${suffix}`;
  const migrosRule = `Migros rule ${suffix}`;
  const cardRule = `Card rule ${suffix}`;
  page.on('dialog', (dialog) => void dialog.accept());

  await addExpenseCategory(page, groupName, categoryName);
  await addPayee(page, payeeName);
  await addTag(page, tagName);

  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(bankName);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: bankName }),
  ).toBeVisible();
  const accountForm = await openAddAccount(page);
  await chooseOption(accountForm.getByLabel('Bank'), bankName);
  await accountForm.getByLabel('Account name').fill(accountName);
  await chooseOption(accountForm.getByLabel('Import format'), 'UBS CSV');
  await accountForm.getByRole('button', { name: 'Add Account' }).click();
  await expect(accountListEntry(page, accountName)).toBeVisible();

  // "Add Rule" opens the Add drawer with the whole Rule form; the New Rule page is gone
  expect((await page.goto('/rules/new'))?.status()).toBe(404);
  await page.goto('/rules');
  await page.getByRole('link', { name: 'Add Rule' }).click();
  await expect(page).toHaveURL(/[?&]add=rule/);
  const drawer = page.getByRole('dialog', { name: 'Add Rule' });
  const form = drawer.getByRole('form', { name: 'Rule' });
  const submit = drawer.getByRole('button', { name: 'Add Rule' });

  // A catastrophic regex is refused when the Rule is saved, the drawer staying open
  await form.getByLabel('Name', { exact: true }).fill(migrosRule);
  await chooseOption(form.getByLabel('Condition 1 operator'), 'matches regex');
  await form.getByLabel('Condition 1 value').fill('(a+)+');
  await chooseOption(form.getByLabel('Set Payee'), payeeName);
  await submit.click();
  await expect(form.getByRole('alert')).toContainText('nested repetition');
  await expect(drawer).toBeVisible();

  // The first Rule: Migros card payments on this Account get a Payee and a Category
  await chooseOption(form.getByLabel('Condition 1 operator'), 'contains');
  await form.getByLabel('Condition 1 value').fill('MIGROS exemple');
  await form.getByRole('button', { name: 'Add condition' }).click();
  await chooseOption(form.getByLabel('Condition 2 field'), 'Account');
  await form.getByRole('checkbox', { name: accountLabel }).check();
  await chooseOption(form.getByLabel('Set Category'), categoryName);
  await submit.click();
  // The drawer closes on the new Rule, selected in the detail pane, and the page says so
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/[?&]add=/);
  await expect(page.getByRole('status').filter({ hasText: 'added.' })).toHaveText(
    `Rule ${migrosRule} added.`,
  );
  await expect(page.getByRole('article', { name: migrosRule })).toBeVisible();

  // The second Rule, from a link that opens the drawer: payments of 10 to 100 get a Tag
  await page.goto('/rules?add=rule');
  await form.getByLabel('Name', { exact: true }).fill(cardRule);
  await chooseOption(form.getByLabel('Condition 1 field'), 'Account');
  await form.getByRole('checkbox', { name: accountLabel }).check();
  await form.getByRole('button', { name: 'Add condition' }).click();
  await chooseOption(form.getByLabel('Condition 2 field'), 'Amount');
  await chooseOption(form.getByLabel('Condition 2 operator'), 'between');
  await form.getByLabel('Condition 2 value').fill('-100.00');
  await form.getByLabel('Condition 2 to').fill('-10');
  await form.getByRole('checkbox', { name: tagName }).check();
  await submit.click();
  await expect(page.getByRole('article', { name: cardRule })).toBeVisible();

  const rules = page.getByRole('navigation', { name: 'Rules list' });
  const migrosRow = rules.getByRole('listitem').filter({ hasText: migrosRule });
  const cardRow = rules.getByRole('listitem').filter({ hasText: cardRule });
  const detail = (name: string) => page.getByRole('article', { name });
  const runNumber = async (name: string) =>
    Number(
      (
        await rules
          .locator('li[data-rule-id]', { hasText: name })
          .getByTitle('Run order', { exact: true })
          .textContent()
      )?.replace('#', ''),
    );

  // Each Rule flows into the Category it sets, named with its Category Group, ...
  await page.goto(`/rules?q=${suffix}`);
  await expect(migrosRow).toContainText(`sets ${groupName} › ${categoryName}`);
  await expect(cardRow).toContainText('sets No Category');
  await expect(rules.getByRole('list', { name: 'Categories' }).getByRole('listitem')).toHaveText([
    new RegExp(`${groupName}${categoryName}Matches: \\d+`),
    /No Category/,
  ]);
  // ... or into the Payee
  await rules.getByRole('link', { name: 'Payee', exact: true }).click();
  await expect(page).toHaveURL(/[?&]group=payee/);
  await expect(migrosRow).toContainText(`sets ${payeeName}`);
  await expect(cardRow).toContainText('sets No Payee');
  await rules.getByRole('link', { name: 'Category', exact: true }).click();
  await expect(page).not.toHaveURL(/[?&]group=/);

  // Picking a Rule in the list spells it out in the detail pane
  await page.goto('/rules');
  await migrosRow.getByRole('link').click();
  await expect(page).toHaveURL(/[?&]rule=/);
  await expect(detail(migrosRule)).toContainText(`Description contains "MIGROS exemple"`);
  await expect(detail(migrosRule)).toContainText(`Account is ${accountLabel}`);
  await expect(detail(migrosRule).getByRole('list', { name: 'Sets' })).toContainText(
    `Payee: ${payeeName}Category: ${groupName} › ${categoryName}`,
  );
  await cardRow.getByRole('link').click();
  await expect(detail(cardRule)).toContainText('Amount between -100.00 and -10.00');
  await expect(detail(cardRule)).toContainText(`Tag: ${tagName}`);

  // Picking it again puts it away
  await cardRow.getByRole('link').click();
  await expect(detail(cardRule)).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]rule=/);

  // The filter narrows the list to Rules whose name, conditions or actions match
  await page.getByLabel('Filter Rules').fill('MIGROS exemple');
  await page.getByLabel('Filter Rules').press('Enter');
  await expect(migrosRow).toBeVisible();
  await expect(cardRow).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(cardRow).toBeVisible();

  // Drag the card Rule above the Migros Rule, from one Category to another; the new order is saved
  await cardRow.getByRole('img', { name: `Drag ${cardRule}` }).dragTo(migrosRow);
  await expect(rules).toHaveAttribute('aria-busy', 'false');
  await page.reload();
  expect(await runNumber(cardRule)).toBeLessThan(await runNumber(migrosRule));

  // The detail pane's move buttons change the order too
  await cardRow.getByRole('link').click();
  await detail(cardRule)
    .getByRole('button', { name: `Move ${cardRule} down` })
    .click();
  await expect(rules).toHaveAttribute('aria-busy', 'false');
  await page.reload();
  expect(await runNumber(migrosRule)).toBeLessThan(await runNumber(cardRule));
  await detail(cardRule)
    .getByRole('button', { name: `Move ${cardRule} up` })
    .click();
  await expect(rules).toHaveAttribute('aria-busy', 'false');

  // Import: the preview shows what the Rules set and which Rule set each
  await page.goto('/accounts');
  await openAccountManage(page, accountName);
  await page.getByLabel('Bank file (UBS CSV)').setInputFiles(UBS_OCTOBER);
  await page.getByRole('button', { name: 'Preview import' }).click();
  const entries = page.getByRole('table', { name: 'Entries' }).locator('tbody tr');
  const migros = entries.filter({ hasText: '9930275TI0000102' });
  await expect(migros).toContainText(`Payee${payeeName} (Rule ${migrosRule})`);
  await expect(migros).toContainText(`Category${groupName} › ${categoryName} (Rule ${migrosRule})`);
  await expect(migros).toContainText(`Tags${tagName} (Rule ${cardRule})`);
  await expect(entries.filter({ hasText: '9930274TI0000101' })).toContainText('No Rule matched');

  // Disabling a Rule takes it out of the preview
  const previewUrl = page.url();
  await page.goto(`/rules?q=${suffix}`);
  await cardRow.getByRole('link').click();
  await detail(cardRule).getByRole('switch', { name: 'Enabled' }).click();
  await expect(detail(cardRule).getByRole('switch', { name: 'Disabled' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(cardRow).toContainText('(Disabled)');
  await page.goto(previewUrl);
  await expect(migros).not.toContainText(tagName);
  await page.getByRole('button', { name: /Commit import/ }).click();
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();

  // Clean up: Rules are global
  await page.goto(`/rules?q=${suffix}`);
  await migrosRow.getByRole('link').click();
  await detail(migrosRule).getByRole('button', { name: 'Delete' }).click();
  await expect(migrosRow).toHaveCount(0);
  await cardRow.getByRole('link').click();
  await detail(cardRule).getByRole('button', { name: 'Delete' }).click();
  await expect(cardRow).toHaveCount(0);
});

test('the Add Rule drawer keeps its footer in view, closes like every Add drawer, and asks before discarding', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.goto('/rules?q=nothing-matches');
  const addRule = page.getByRole('link', { name: 'Add Rule' });
  const drawer = page.getByRole('dialog', { name: 'Add Rule' });

  // A long Rule scrolls inside the drawer; Cancel and Add Rule stay at its foot
  await addRule.click();
  const form = drawer.getByRole('form', { name: 'Rule' });
  for (let i = 0; i < 8; i += 1) await form.getByRole('button', { name: 'Add condition' }).click();
  await expect(form.getByLabel('Condition 9 value')).toBeAttached();
  await expect(drawer.getByRole('button', { name: 'Add Rule' })).toBeInViewport();
  await expect(drawer.getByRole('button', { name: 'Cancel' })).toBeInViewport();

  // Conditions added count as unsaved: closing asks first
  const asked: string[] = [];
  page.once('dialog', (dialog) => {
    asked.push(dialog.message());
    return dialog.dismiss();
  });
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => asked).toEqual(['Discard unsaved changes?']);
  await expect(drawer).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/rules\?q=nothing-matches$/);
  await expect(addRule).toBeFocused();

  // An untouched form closes without asking, by Cancel or the browser's Back
  await addRule.click();
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toBeHidden();
  await addRule.click();
  await expect(drawer).toBeVisible();
  await page.goBack();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/rules\?q=nothing-matches$/);
});

test('edits a Rule with the same fields as the Add drawer', async ({ page }) => {
  const suffix = Date.now();
  const name = `Edit rule ${suffix}`;
  const renamed = `Edited rule ${suffix}`;
  const tagName = `edit ${suffix}`;
  await addTag(page, tagName);

  await page.goto('/rules?add=rule');
  const drawer = page.getByRole('dialog', { name: 'Add Rule' });
  await drawer.getByLabel('Name', { exact: true }).fill(name);
  await drawer.getByLabel('Condition 1 value').fill(`EDIT ${suffix}`);
  await drawer.getByRole('checkbox', { name: tagName }).check();
  await drawer.getByRole('checkbox', { name: 'Enabled' }).uncheck();
  await drawer.getByRole('button', { name: 'Add Rule' }).click();
  const detail = page.getByRole('article', { name });
  await expect(detail).toContainText(`Description contains "EDIT ${suffix}"`);
  await expect(detail.getByRole('switch', { name: 'Disabled' })).toBeVisible();

  await detail.getByRole('link', { name: 'Edit Rule', exact: true }).click();
  const editing = page.getByRole('dialog', { name: 'Edit Rule' });
  const form = editing.getByRole('form', { name: 'Rule' });
  await expect(form.getByLabel('Name', { exact: true })).toHaveValue(name);
  await expect(form.getByRole('checkbox', { name: tagName })).toBeChecked();
  await expect(form.getByRole('checkbox', { name: 'Enabled' })).not.toBeChecked();

  // Closing with a change asks first, one that touches no field (a condition added) included
  await form.getByRole('button', { name: 'Add condition' }).click();
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toBe('Discard unsaved changes?');
    void dialog.dismiss();
  });
  await page.keyboard.press('Escape');
  await expect(editing).toBeVisible();
  await form.getByRole('button', { name: 'Remove condition 2' }).click();

  await form.getByLabel('Name', { exact: true }).fill(renamed);
  await form.getByRole('checkbox', { name: 'Enabled' }).check();
  await editing.getByRole('button', { name: 'Save' }).click();

  // It closes on the Rule, saved, with focus back on its Edit button
  await expect(editing).toBeHidden();
  await expect(page).toHaveURL(/\/rules\?rule=[0-9a-f-]+$/);
  await expect(page.getByRole('status').filter({ hasText: `Rule ${renamed} saved.` })).toHaveCount(
    1,
  );
  await expect(page.getByRole('article', { name: renamed })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit Rule', exact: true })).toBeFocused();

  await page.goto(`/rules?q=${suffix}`);
  await page
    .getByRole('navigation', { name: 'Rules list' })
    .getByRole('link', { name: renamed })
    .click();
  const edited = page.getByRole('article', { name: renamed });
  await expect(edited.getByRole('switch', { name: 'Enabled' })).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await edited.getByRole('button', { name: 'Delete' }).click();
  await expect(edited).toHaveCount(0);
});

test('a date condition shows its own date after the one above it is removed', async ({ page }) => {
  await page.goto('/rules?add=rule');
  const form = page.getByRole('form', { name: 'Rule' });
  await chooseOption(form.getByLabel('Condition 1 field'), 'Booking date');
  await form.getByLabel('Condition 1 value', { exact: true }).fill('01.01.2025');
  await form.getByRole('button', { name: 'Add condition' }).click();
  await chooseOption(form.getByLabel('Condition 2 field'), 'Booking date');
  await form.getByLabel('Condition 2 value', { exact: true }).fill('15.06.2025');

  await form.getByRole('button', { name: 'Remove condition 1' }).click();
  await expect(form.getByLabel('Condition 1 value', { exact: true })).toHaveValue('15.06.2025');
});
