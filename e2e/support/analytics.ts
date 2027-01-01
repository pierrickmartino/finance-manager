import { expect, type Page } from '@playwright/test';
import {
  isQuickPeriodPreset,
  presetShortLabel,
  presetStarts,
  type PeriodPreset,
} from '../../src/lib/analytics/period';
import { formatPeriod } from '../../src/lib/format';
import { createAccount, listAccounts } from '../../src/server/services/accounts';
import { createBank } from '../../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../../src/server/services/categories';
import { swissToday } from '../../src/server/services/fx/dates';
import { editClassification } from '../../src/server/services/transactions';
import { createManualTransaction } from '../../src/server/services/transactions/manual';
import { withServices } from './services';

/**
 * What the Analytics specs share (analytics.spec.ts, card-period.spec.ts): the data they seed,
 * today's dates as the Periods read them, and the page's sections, Period control and heatmaps.
 */

export interface Seeded {
  description: string;
  account: string;
  /** Its Bank's name, as the Account balances card lists it. */
  bank: string;
}

/**
 * A salary booked today, so it falls in the current interval of every Period, on an Account holding
 * money since 2021, so Net worth has a value at every interval end of every Period here.
 */
export async function seedSalary(suffix: number): Promise<Seeded> {
  const description = `Analytics salary ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Analytics bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Analytics account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 1_000_00,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Pay ${suffix}`, type: 'income' });
    const salary = await createCategory(ctx, { groupId: group.id, name: 'Salary' });
    const transaction = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: swissToday(),
      amountMinor: 4321_00,
      description,
    });
    await editClassification(ctx, transaction.id, { categoryId: salary.id });
  });
  return {
    description,
    account: `Analytics bank ${suffix} · Analytics account ${suffix}`,
    bank: `Analytics bank ${suffix}`,
  };
}

/** A grocery purchase booked today, in the current interval of every Period; its description. */
export async function seedGrocery(suffix: number): Promise<string> {
  const description = `Analytics groceries ${suffix}`;
  await withServices(async (ctx) => {
    const account = (await listAccounts(ctx)).find(
      (item) => item.name === `Analytics account ${suffix}`,
    );
    const group = await createCategoryGroup(ctx, { name: `Living ${suffix}`, type: 'expense' });
    const groceries = await createCategory(ctx, { groupId: group.id, name: 'Groceries' });
    const transaction = await createManualTransaction(ctx, {
      accountId: account!.id,
      bookingDate: swissToday(),
      amountMinor: -87_00,
      description,
    });
    await editClassification(ctx, transaction.id, { categoryId: groceries.id });
  });
  return description;
}

/**
 * An older Transaction on a seeded Account (by default seedSalary's), early in 2021: no Period
 * starts before the first Transaction, so this lets every preset here read from the start it
 * gives, whatever else the database holds. A test that reads a Period's intervals needs it.
 */
export async function seedOldPurchase(
  suffix: number,
  accountName = `Analytics account ${suffix}`,
): Promise<void> {
  await withServices(async (ctx) => {
    const account = (await listAccounts(ctx)).find((item) => item.name === accountName);
    await createManualTransaction(ctx, {
      accountId: account!.id,
      bookingDate: '2021-01-05',
      amountMinor: -10_00,
      description: `Analytics old purchase ${suffix}`,
    });
  });
}

export const TODAY = swissToday();
export const [YEAR, MONTH] = TODAY.split('-') as [string, string];
export const LAST_YEAR = Number(YEAR) - 1;
export const QUARTER = `${YEAR}-Q${Math.ceil(Number(MONTH) / 3)}`;
export const CURRENT_MONTH = formatPeriod(`${YEAR}-${MONTH}`);
export const STARTS = presetStarts(TODAY);
export const ROLLING_START = STARTS['rolling-12-months'];
/** Last 12 months reaches into 13 calendar months, unless it starts on a month's first day. */
export const ROLLING_MONTHS = ROLLING_START.endsWith('-01') ? 12 : 13;
/**
 * The years before this one of the shortest "Since" preset drawn by quarter: in January, Since
 * last year holds 13 months, which are still drawn by month.
 */
const QUARTERLY_YEARS = MONTH === '01' ? 2 : 1;
export const QUARTERLY_PRESET = `this-year-and-last-${QUARTERLY_YEARS}` as const;
export const QUARTERLY_START_YEAR = Number(YEAR) - QUARTERLY_YEARS;
/** By quarter: four for each earlier year, then this year's up to the current one. */
export const QUARTERS = 4 * QUARTERLY_YEARS + Math.ceil(Number(MONTH) / 3);

/** Analytics' Period control: a form named "Period". */
export const periodControl = (page: Page) => page.getByRole('form', { name: 'Period' });

/** More's dropdown in the Period control: every preset that is not one tap away. */
const morePeriods = (page: Page) => periodControl(page).getByLabel('More Periods');

/** A preset's segment in the Period control: its short name, then its full name. */
const periodSegment = (page: Page, preset: Parameters<typeof presetShortLabel>[0]) =>
  periodControl(page).getByRole('link', { name: new RegExp(`^${presetShortLabel(preset)},`) });

/** Picks a Period preset in the page's Period control: its segment, or under More. */
export async function pickPeriod(page: Page, preset: PeriodPreset): Promise<void> {
  if (isQuickPeriodPreset(preset)) await periodSegment(page, preset).click();
  else await morePeriods(page).selectOption(preset);
}

/** The Period control marks `preset` as the page's: its segment current, or More's pick. */
export async function expectPeriod(page: Page, preset: PeriodPreset): Promise<void> {
  const current = periodControl(page).locator('[aria-current="true"]');
  if (isQuickPeriodPreset(preset)) {
    await expect(periodSegment(page, preset)).toHaveAttribute('aria-current', 'true');
    await expect(current).toHaveCount(1);
    await expect(morePeriods(page)).toHaveValue('');
  } else {
    await expect(current).toHaveCount(0);
    await expect(morePeriods(page)).toHaveValue(preset);
  }
}

/** A day `count` months before today's month, mid-month. */
export function monthsAgo(count: number): string {
  const date = new Date(Date.UTC(Number(YEAR), Number(MONTH) - 1 - count, 15));
  return date.toISOString().slice(0, 10);
}

export const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

export const heatmap = (page: Page, name: string) => region(page, name).getByRole('table');

/** A heatmap's column headers: the intervals (a partial one's mark under its name), then Total. */
export async function columns(page: Page, name: string): Promise<string[]> {
  return heatmap(page, name).getByRole('columnheader').allInnerTexts();
}

/** A heatmap's row by its header. */
export const heatmapRow = (page: Page, name: string, row: string) =>
  heatmap(page, name)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: row, exact: true }) });

/**
 * Purchases booked today in three Categories, so the section is a ranking (as a stacked bar
 * Card is from three series on), the first large enough to lead it in a shared DB.
 */
export async function seedPurchase(
  suffix: number,
): Promise<{ description: string; group: string }> {
  const description = `Analytics purchase ${suffix}`;
  const groupName = `Spend ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Spending bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Spending account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: groupName, type: 'expense' });
    // Each test's Furniture a cent larger than every one seeded before it, so the newest ranks
    // first among them and stays named on the ring, which names five (ADR-0036).
    const seeded = await ctx.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM category WHERE name = 'Furniture'`,
    );
    const furniture = -(987_654_32 + Number(seeded.rows[0]?.count ?? 0));
    for (const [name, amountMinor, label] of [
      ['Furniture', furniture, description],
      ['Lamps', -300_00, `${description} lamp`],
      ['Rugs', -200_00, `${description} rug`],
    ] as const) {
      const category = await createCategory(ctx, { groupId: group.id, name });
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: swissToday(),
        amountMinor,
        description: label,
      });
      await editClassification(ctx, transaction.id, { categoryId: category.id });
    }
  });
  return { description, group: groupName };
}

/** Where `setAsideTransactions` keeps every Transaction while a test reads an empty household. */
const SET_ASIDE_TRANSACTIONS = 'transaction_set_aside';

/**
 * Sets every Transaction aside, so Analytics reads a household with none: the E2E database is
 * shared by the run, and earlier specs have booked Transactions. The table moves aside whole and
 * an empty one like it takes its name; `restoreTransactions` puts it back as it was. Only reads
 * may run in between: the stand-in has no triggers and nothing references it.
 */
export async function setAsideTransactions(): Promise<void> {
  await withServices((ctx) =>
    ctx.db.query(
      `BEGIN;
       ALTER TABLE "transaction" RENAME TO ${SET_ASIDE_TRANSACTIONS};
       CREATE TABLE "transaction" (LIKE ${SET_ASIDE_TRANSACTIONS} INCLUDING ALL);
       COMMIT;`,
    ),
  );
}

/** Puts back the Transactions `setAsideTransactions` set aside, leaving the data as it was. */
export async function restoreTransactions(): Promise<void> {
  await withServices((ctx) =>
    ctx.db.query(
      `BEGIN;
       DROP TABLE "transaction";
       ALTER TABLE ${SET_ASIDE_TRANSACTIONS} RENAME TO "transaction";
       COMMIT;`,
    ),
  );
}
