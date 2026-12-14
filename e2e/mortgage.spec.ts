import { expect, test, type Locator, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { addDays, swissToday } from '../src/server/services/fx/dates';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { splitTransaction } from '../src/server/services/transactions/split';
import { linkTransfer, splitLineSide, transactionSide } from '../src/server/services/transfers';
import { withServices } from './support/services';

const OPENING_DATE = '2021-01-01';

interface Household {
  current: string;
  fixed: string;
  saron: string;
  pillar: string;
}

/**
 * A current Account, two loan Accounts not yet in any Mortgage and a 3a Account holding
 * CHF 20'000, all at one Bank.
 */
async function seedAccounts(suffix: number): Promise<Household> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Mortgage bank ${suffix}` });
    const account = async (
      name: string,
      kind: 'current' | 'loan' | '3a',
      openingBalanceMinor: number,
    ) =>
      (
        await createAccount(ctx, {
          bankId: bank.id,
          kind,
          importFormat: null,
          name,
          currency: 'CHF',
          openingBalanceMinor,
          openingDate: OPENING_DATE,
        })
      ).id;
    return {
      current: await account(`Household ${suffix}`, 'current', 100_000_00),
      fixed: await account(`Fixed 10y ${suffix}`, 'loan', 0),
      saron: await account(`SARON ${suffix}`, 'loan', 0),
      pillar: await account(`Pillar 3a ${suffix}`, '3a', 20_000_00),
    };
  });
}

/**
 * Ten days ago, a combined debit of CHF 6'250: a Mortgage interest line of CHF 1'250 naming the
 * fixed Tranche, and a Principal repayment line of CHF 5'000 linked as a Transfer to it. Twenty
 * days ago, CHF 7'000 moved by a Transfer into the 3a.
 */
async function seedPayments(household: Household, suffix: number): Promise<void> {
  const today = swissToday();
  await withServices(async (ctx) => {
    const group = await createCategoryGroup(ctx, { name: `Housing ${suffix}`, type: 'expense' });
    const interest = await createCategory(ctx, { groupId: group.id, name: 'Mortgage interest' });
    const manual = async (accountId: string, daysAgo: number, amountMinor: number) =>
      (
        await createManualTransaction(ctx, {
          accountId,
          bookingDate: addDays(today, -daysAgo),
          amountMinor,
          description: `Mortgage ${suffix}`,
        })
      ).id;

    const payment = await manual(household.current, 10, -6_250_00);
    const split = await splitTransaction(ctx, payment, [
      { amountMinor: -1_250_00, categoryId: interest.id, trancheId: household.fixed },
      { amountMinor: -5_000_00, categoryId: interest.id },
    ]);
    const repayment = await manual(household.fixed, 10, 5_000_00);
    await linkTransfer(ctx, {
      sides: [splitLineSide(split.splitLines[1]!.id), transactionSide(repayment)],
    });

    const contributionOut = await manual(household.current, 20, -7_000_00);
    const contributionIn = await manual(household.pillar, 20, 7_000_00);
    await linkTransfer(ctx, {
      sides: [transactionSide(contributionOut), transactionSide(contributionIn)],
    });
  });
}

interface TrancheFields {
  account: string;
  rateType: 'Fixed' | 'SARON';
  rate: string;
  openingBalance: string;
  maturityDate?: string;
}

async function addTranche(page: Page, fields: TrancheFields): Promise<void> {
  const form = page.getByRole('form', { name: 'Add a Tranche' });
  await form.getByLabel('Loan Account').selectOption({ label: fields.account });
  await form.getByLabel('Rate type').selectOption({ label: fields.rateType });
  await form.getByLabel('Rate (%)').fill(fields.rate);
  await form.getByLabel('Opening balance').fill(fields.openingBalance);
  await form.getByLabel('Start date').fill(OPENING_DATE);
  if (fields.maturityDate) await form.getByLabel('Maturity date').fill(fields.maturityDate);
  await form.getByRole('button', { name: 'Add Tranche' }).click();
  await expect(
    page.getByRole('table', { name: 'Tranches' }).getByRole('link', {
      name: fields.account.split(' · ')[0],
      exact: true,
    }),
  ).toBeVisible();
}

/** The figure shown under `label` on the Mortgage page. */
function figure(scope: Page | Locator, label: string): Locator {
  return scope.getByRole('group', { name: label, exact: true });
}

test('a Mortgage page shows its Tranches, Net debt, interest and Debt reduction', async ({
  page,
}) => {
  const suffix = Date.now();
  const bankName = `Mortgage bank ${suffix}`;
  const household = await seedAccounts(suffix);
  const mortgageName = `Home ${suffix}`;

  await page.goto('/mortgages');
  const create = page.getByRole('form', { name: 'New Mortgage' });
  await create.getByLabel('Mortgage name').fill(mortgageName);
  await create.getByRole('button', { name: 'Add Mortgage' }).click();
  await page
    .getByRole('list', { name: 'Mortgages' })
    .getByRole('link', { name: mortgageName })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: mortgageName })).toBeVisible();

  await addTranche(page, {
    account: `Fixed 10y ${suffix} · ${bankName} (CHF)`,
    rateType: 'Fixed',
    rate: '1.25',
    openingBalance: '-500000',
    maturityDate: '2031-01-01',
  });
  await addTranche(page, {
    account: `SARON ${suffix} · ${bankName} (CHF)`,
    rateType: 'SARON',
    rate: '0.80',
    openingBalance: '-300000',
  });

  const pledge = page.getByRole('form', { name: 'Pledge a 3a' });
  await pledge
    .getByLabel('3a Account')
    .selectOption({ label: `Pillar 3a ${suffix} · ${bankName} (CHF)` });
  await pledge.getByRole('button', { name: 'Pledge' }).click();
  await expect(
    page.getByRole('table', { name: 'Pledged 3a', exact: true }).getByRole('row', {
      name: new RegExp(`Pillar 3a ${suffix}`),
    }),
  ).toContainText("CHF 20'000.00");

  await seedPayments(household, suffix);
  await page.reload();

  const tranches = page.getByRole('table', { name: 'Tranches', exact: true });
  await expect(
    tranches.getByRole('row', { name: new RegExp(`Fixed 10y ${suffix}`) }),
  ).toContainText("CHF -495'000.00");
  await expect(tranches.getByRole('row', { name: new RegExp(`SARON ${suffix}`) })).toContainText(
    "CHF -300'000.00",
  );
  await expect(figure(page, 'Outstanding balance')).toContainText("CHF -795'000.00");
  // Outstanding balance less the Pledged 3a balance of CHF 27'000.
  await expect(figure(page, 'Net debt')).toContainText("CHF -768'000.00");

  await expect(figure(page, 'Mortgage interest')).toContainText("CHF 1'250.00");
  const debtReduction = page.getByRole('region', { name: 'Debt reduction' });
  await expect(figure(debtReduction, 'Principal repayments')).toContainText("CHF 5'000.00");
  await expect(figure(debtReduction, 'Indirect amortisation')).toContainText("CHF 7'000.00");

  await page.getByText(`Edit SARON ${suffix} terms`).click();
  const edit = page.getByRole('form', { name: `Edit SARON ${suffix} terms` });
  await edit.getByLabel('Rate (%)').fill('0.90');
  await edit.getByRole('button', { name: 'Save terms' }).click();
  await expect(tranches.getByRole('row', { name: new RegExp(`SARON ${suffix}`) })).toContainText(
    'SARON + 0.90%',
  );
});
