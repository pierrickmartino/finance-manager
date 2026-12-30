import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { openEditDrawer } from './support/edit-drawer';
import { withServices } from './support/services';

const FIXTURES = path.join(import.meta.dirname, '../test/fixtures/import/ubs');
const UBS_OCTOBER = path.join(FIXTURES, 'ubs-chf-2025-10.csv');
const UBS_NOVEMBER = path.join(FIXTURES, 'ubs-chf-2025-10-16_2025-11-15-overlap.csv');

test('a Dormant Account is no longer Stale, until an Import adds newer Transactions', async ({
  page,
}) => {
  // Shared E2E database: a unique name, and no IBAN on the Account (IBANs are unique)
  const name = `Dormant ${Date.now()}`;
  const { bank, account } = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name,
      currency: 'CHF',
      kind: 'current',
      importFormat: 'ubs_csv',
      openingBalanceMinor: 0,
    });
    return { bank, account };
  });
  const manage = `/accounts/${account.id}?tab=manage`;
  const stale = page.getByText(/This Account is Stale/);
  const main = page.getByRole('main');

  await page.goto(manage);
  await page.getByLabel('Bank file (UBS CSV)').setInputFiles(UBS_OCTOBER);
  await page.getByRole('button', { name: 'Preview import' }).click();
  await page.getByRole('button', { name: 'Commit import (14 new)' }).click();
  await expect(stale).toBeVisible();

  // Marked Dormant in the Edit drawer
  const drawer = await openEditDrawer(page, main, 'Account', `Edit ${name}`);
  const dormant = drawer.getByRole('checkbox', { name: 'Dormant' });
  await expect(dormant).not.toBeChecked();
  await dormant.check();
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText('· Dormant')).toBeVisible();
  await expect(stale).toHaveCount(0);

  await page.goto('/accounts');
  await expect(main.getByRole('listitem').filter({ hasText: name }).last()).toContainText(
    '(dormant)',
  );
  await page.goto(`/banks?bank=${bank.id}`);
  await expect(main.getByText('(dormant)').first()).toBeVisible();

  // Newer Transactions end it, as the preview says first
  await page.goto(manage);
  await page.getByLabel('Bank file (UBS CSV)').setInputFiles(UBS_NOVEMBER);
  await page.getByRole('button', { name: 'Preview import' }).click();
  await expect(page.getByText('the Account will no longer be Dormant')).toBeVisible();
  await page.getByRole('button', { name: /Commit import/ }).click();
  await expect(stale).toBeVisible();
  await expect(main.getByText('· Dormant')).toHaveCount(0);

  // Undoing that Import brings it back
  await page.getByRole('link', { name: path.basename(UBS_NOVEMBER) }).click();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Undo import' }).click();
  await expect(page.getByText('This Import was undone.')).toBeVisible();
  await page.goto(manage);
  await expect(main.getByText('· Dormant')).toBeVisible();
});
