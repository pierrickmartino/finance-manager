import type { Page } from '@playwright/test';

/** Goes to a page through the Pages menu of the app bar's trail: a client-side navigation. */
export async function openPage(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('button', { name: /switch page$/i })
    .click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name, exact: true })
    .click();
}
