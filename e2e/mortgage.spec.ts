import { editDrawer } from './support/edit-drawer';
import { chooseOption } from './support/accounts';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '../src/lib/format';
import { addDrawer, openAddFromMenu } from './support/add-drawer';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { archiveAccount, createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { addDays, swissToday } from '../src/server/services/fx/dates';
import {
  addTranche as addTrancheService,
  createMortgage,
  listTrancheCandidates,
  listTrancheChoices,
} from '../src/server/services/mortgages';
import { createRealEstate, recordValuation } from '../src/server/services/real-estate';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { splitTransaction } from '../src/server/services/transactions/split';
import { linkTransfer, splitLineSide, transactionSide } from '../src/server/services/transfers';
import { restoreAccounts } from './support/attention';
import { withServices } from './support/services';

/** A date as the default Settings write it, as in a Tranche's name. */
const writeDate = createFormatter(DEFAULT_DISPLAY_SETTINGS).date;
const OPENING_DATE = '2021-01-01';
/** The SARON Tranche starts after the loan Account's first Transaction (ADR-0043). */
const SARON_START = '2022-01-01';

interface Household {
  current: string;
  loan: string;
  pillar: string;
}

/**
 * A current Account, one loan Account owing CHF 800'000 at the bank, not yet in any Mortgage, with
 * a CHF 100 fee booked in 2021, and a 3a Account holding CHF 20'000, all at one Bank.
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
    const household = {
      current: await account(`Household ${suffix}`, 'current', 100_000_00),
      loan: await account(`Mortgage account ${suffix}`, 'loan', -800_000_00),
      pillar: await account(`Pillar 3a ${suffix}`, '3a', 20_000_00),
    };
    await createManualTransaction(ctx, {
      accountId: household.loan,
      bookingDate: '2021-03-31',
      amountMinor: -100_00,
      description: `Loan fee ${suffix}`,
    });
    return household;
  });
}

/**
 * Ten days ago, a combined debit of CHF 6'250: a Mortgage interest line of CHF 1'250 naming the
 * fixed Tranche, and a Principal repayment line of CHF 5'000 linked as a Transfer to the loan
 * Account, naming no Tranche yet. Twenty days ago, CHF 7'000 moved by a Transfer into the 3a.
 * Returns the repayment's loan Account side.
 */
async function seedPayments(household: Household, suffix: number): Promise<string> {
  const today = swissToday();
  return withServices(async (ctx) => {
    const group = await createCategoryGroup(ctx, { name: `Housing ${suffix}`, type: 'expense' });
    const interest = await createCategory(ctx, { groupId: group.id, name: 'Mortgage interest' });
    const fixed = (await listTrancheChoices(ctx, { currency: 'CHF' })).find(
      (choice) => choice.name === `Mortgage account ${suffix} · ${writeDate(OPENING_DATE)}`,
    )!;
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
      { amountMinor: -1_250_00, categoryId: interest.id, trancheId: fixed.id },
      { amountMinor: -5_000_00, categoryId: interest.id },
    ]);
    const repayment = await manual(household.loan, 10, 5_000_00);
    await linkTransfer(ctx, {
      sides: [splitLineSide(split.splitLines[1]!.id), transactionSide(repayment)],
    });

    const contributionOut = await manual(household.current, 20, -7_000_00);
    const contributionIn = await manual(household.pillar, 20, 7_000_00);
    await linkTransfer(ctx, {
      sides: [transactionSide(contributionOut), transactionSide(contributionIn)],
    });
    return repayment;
  });
}

interface TrancheFields {
  account: string;
  /** The Tranche's name on the Mortgage page once added. */
  name: string;
  rateType: 'Fixed' | 'SARON';
  rate: string;
  amountBorrowed: string;
  startDate: string;
  maturityDate?: string;
}

/** Opens the Mortgages page's Add menu and picks `item`, opening its Add drawer. */
async function openAddMenu(page: Page, item: 'Mortgage' | 'Real Estate'): Promise<void> {
  await openAddFromMenu(page, item);
}

/** Opens a Tranche's Edit drawer from its row. Its name says its loan Account and its terms. */
async function openTrancheEdit(page: Page, tranche: string): Promise<Locator> {
  await page
    .getByRole('table', { name: 'Tranches', exact: true })
    .getByRole('row', { name: new RegExp(tranche) })
    .getByRole('link', { name: /^Edit / })
    .click();
  return editDrawer(page, 'Tranche');
}

async function addTranche(page: Page, fields: TrancheFields): Promise<void> {
  await page.getByRole('link', { name: 'Add Tranche' }).click();
  const drawer = addDrawer(page, 'Tranche');
  await chooseOption(drawer.getByLabel('Loan Account'), fields.account);
  await chooseOption(drawer.getByLabel('Rate type'), fields.rateType);
  await drawer.getByLabel('Rate (%)').fill(fields.rate);
  await drawer.getByLabel('Amount borrowed').fill(fields.amountBorrowed);
  await drawer.getByLabel('Start date', { exact: true }).fill(fields.startDate);
  if (fields.maturityDate)
    await drawer.getByLabel('Maturity date', { exact: true }).fill(fields.maturityDate);
  await drawer.getByRole('button', { name: 'Add Tranche' }).click();
  await expect(drawer).toBeHidden();
  await expect(
    page.getByRole('table', { name: 'Tranches' }).getByRole('link', {
      name: fields.name,
      exact: true,
    }),
  ).toBeVisible();
}

/** The figure shown under `label` on the Mortgages page or a Mortgage page. */
function figure(scope: Page | Locator, label: string): Locator {
  return scope.getByRole('group', { name: label, exact: true });
}

/** Opens a Real Estate in place on the Mortgages page. */
async function openSection(page: Page, name: string): Promise<void> {
  const button = page.getByRole('button', { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}

test('a Mortgage page shows the Tranches of one loan Account, Net debt, interest and Debt reduction', async ({
  page,
}) => {
  const suffix = Date.now();
  const bankName = `Mortgage bank ${suffix}`;
  const household = await seedAccounts(suffix);
  const mortgageName = `Home ${suffix}`;
  const loan = `Mortgage account ${suffix}`;
  const fixed = `${loan} · ${writeDate(OPENING_DATE)}`;
  const saron = `${loan} · ${writeDate(SARON_START)}`;

  const realEstateName = `House ${suffix}`;
  await withServices((ctx) => createRealEstate(ctx, { name: realEstateName }));

  await page.goto('/mortgages');
  await openAddMenu(page, 'Mortgage');
  await expect(page).toHaveURL(/\/mortgages\?add=mortgage$/);
  const create = addDrawer(page, 'Mortgage');
  await create.getByLabel('Mortgage name').fill(mortgageName);
  await chooseOption(create.getByLabel('Real Estate'), realEstateName);
  await create.getByRole('button', { name: 'Add Mortgage' }).click();
  await expect(create).toBeHidden();
  await expect(
    page.getByRole('status').filter({ hasText: `Mortgage ${mortgageName} added.` }),
  ).toHaveCount(1);
  await openSection(page, realEstateName);
  await page.getByRole('link', { name: mortgageName, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: mortgageName })).toBeVisible();
  await expect(page.getByRole('link', { name: realEstateName })).toHaveAttribute(
    'href',
    /\/mortgages\/real-estate\//,
  );

  await addTranche(page, {
    account: `${loan} · ${bankName} (CHF)`,
    name: loan,
    rateType: 'Fixed',
    rate: '1.25',
    amountBorrowed: '500000',
    startDate: OPENING_DATE,
    maturityDate: '2031-01-01',
  });
  // A second Tranche in the same Account, starting after its first Transaction.
  await addTranche(page, {
    account: `${loan} · ${bankName} (CHF)`,
    name: saron,
    rateType: 'SARON',
    rate: '0.80',
    amountBorrowed: '300000',
    startDate: SARON_START,
  });

  const pledge = page.getByRole('form', { name: 'Pledge a 3a' });
  await chooseOption(pledge.getByLabel('3a Account'), `Pillar 3a ${suffix} · ${bankName} (CHF)`);
  await pledge.getByRole('button', { name: 'Pledge' }).click();
  await expect(
    page.getByRole('table', { name: 'Pledged 3a', exact: true }).getByRole('row', {
      name: new RegExp(`Pillar 3a ${suffix}`),
    }),
  ).toContainText("CHF 20'000.00");

  const repayment = await seedPayments(household, suffix);
  await page.reload();

  const tranches = page.getByRole('table', { name: 'Tranches', exact: true });
  const row = (name: string) => tranches.getByRole('row', { name: new RegExp(name) });
  // The repayment names no Tranche yet: the Account holds two, so it is in neither.
  await expect(row(fixed)).toContainText("CHF 500'000.00");
  await expect(row('Not in any Tranche')).toContainText("CHF -4'900.00");

  await page.goto(`/transactions/${repayment}`);
  const classification = page.getByRole('form', { name: 'Classification' });
  await chooseOption(classification.getByLabel('Repays Tranche'), fixed);
  await classification.getByRole('button', { name: 'Save classification' }).click();
  await expect(classification.getByText('Saved.')).toBeVisible();
  await page.goBack();
  await page.reload();

  await expect(row(fixed)).toContainText("CHF 495'000.00");
  await expect(row(saron)).toContainText("CHF 300'000.00");
  // The 2021 fee is the bank's, in no Tranche.
  await expect(row('Not in any Tranche')).toContainText('CHF 100.00');
  await expect(figure(page, 'Outstanding balance')).toContainText("CHF 795'100");
  // Outstanding balance less the Pledged 3a balance of CHF 27'000.
  await expect(figure(page, 'Net debt')).toContainText("CHF 768'100");

  await expect(figure(page, 'Mortgage interest')).toContainText("CHF 1'250.00");
  const debtReduction = page.getByRole('region', { name: 'Debt reduction' });
  await expect(figure(debtReduction, 'Principal repayments')).toContainText("CHF 5'000.00");
  await expect(figure(debtReduction, 'Indirect amortisation')).toContainText("CHF 7'000.00");

  const edit = await openTrancheEdit(page, saron);
  await edit.getByLabel('Rate (%)').fill('0.90');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(row(saron)).toContainText('SARON + 0.90%');
});

test('a Split line of a loan Account linked as a Transfer names the Tranche it repays', async ({
  page,
}) => {
  const suffix = Date.now();
  const household = await seedAccounts(suffix);
  const fixed = `Mortgage account ${suffix} · ${writeDate(OPENING_DATE)}`;
  const { payment } = await withServices(async (ctx) => {
    const realEstate = await createRealEstate(ctx, { name: `Home ${suffix}` });
    const mortgage = await createMortgage(ctx, {
      name: `Home ${suffix}`,
      realEstateId: realEstate.id,
    });
    const terms = {
      accountId: household.loan,
      rateType: 'fixed',
      maturityDate: '2031-01-01',
    } as const;
    await addTrancheService(ctx, mortgage.id, {
      ...terms,
      rateBasisPoints: 125,
      startDate: OPENING_DATE,
      amountBorrowedMinor: 500_000_00,
    });
    await addTrancheService(ctx, mortgage.id, {
      ...terms,
      rateBasisPoints: 80,
      startDate: SARON_START,
      amountBorrowedMinor: 300_000_00,
    });
    const group = await createCategoryGroup(ctx, { name: `Loan ${suffix}`, type: 'income' });
    const refund = await createCategory(ctx, { groupId: group.id, name: 'Fee refund' });
    const bookingDate = addDays(swissToday(), -10);
    const manual = async (accountId: string, amountMinor: number) =>
      (
        await createManualTransaction(ctx, {
          accountId,
          bookingDate,
          amountMinor,
          description: `Repayment ${suffix}`,
        })
      ).id;
    // CHF 5'000 repaid by a Transfer from the current Account, and a CHF 50 fee refunded.
    const paidIn = await manual(household.loan, 5_050_00);
    const split = await splitTransaction(ctx, paidIn, [
      { amountMinor: 5_000_00, categoryId: refund.id },
      { amountMinor: 50_00, categoryId: refund.id },
    ]);
    await linkTransfer(ctx, {
      sides: [
        splitLineSide(split.splitLines[0]!.id),
        transactionSide(await manual(household.current, -5_000_00)),
      ],
    });
    return { payment: paidIn };
  });

  await page.goto(`/transactions/${payment}`);
  await page.getByText('Edit Split').click();
  const form = page.getByRole('form', { name: 'Split' });
  await expect(form.getByTestId('transfer of line 1')).toBeVisible();
  await chooseOption(form.getByLabel('Tranche of line 1'), fixed);
  await form.getByRole('button', { name: 'Save Split' }).click();
  await expect(form.getByText('Saved.')).toBeVisible();

  await page.reload();
  await page.getByText('Edit Split').click();
  await expect(form.getByLabel('Tranche of line 1')).toHaveText(fixed);
});

// Before the Tranche in a Currency with no FX rate below, which leaves no total debt to try a rate on.
test('the Rate stress test tries another rate on the whole debt, and forgets it on reload', async ({
  page,
}) => {
  await seedSection(Date.now());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mortgages');
  const stress = page.getByRole('region', { name: 'Rate stress test' });
  const slider = stress.getByRole('slider', { name: 'Simulated rate' });
  const francs = async (label: string) =>
    Number((await figure(stress, label).innerText()).split('CHF')[1]!.replace(/[^0-9]/g, ''));
  const opened = await slider.inputValue();

  await slider.fill('500');

  await expect(slider).toHaveAttribute('aria-valuetext', '5.00%');
  const debt = await francs('Outstanding balance today');
  expect(await francs('Yearly interest')).toBeCloseTo(debt * 0.05, -1);
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', '5.05%');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.reload();
  await expect(slider).toHaveValue(opened);
});

test('editing a Tranche in a Currency without decimals keeps its amount borrowed', async ({
  page,
}) => {
  const suffix = Date.now();
  const loan = `Yen loan ${suffix}`;
  const mortgageId = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Yen bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'loan',
      importFormat: null,
      name: loan,
      currency: 'JPY',
      openingBalanceMinor: -50_000_000,
      openingDate: OPENING_DATE,
    });
    const realEstate = await createRealEstate(ctx, { name: `Tokyo flat ${suffix}` });
    const mortgage = await createMortgage(ctx, {
      name: `Tokyo flat ${suffix}`,
      realEstateId: realEstate.id,
    });
    await addTrancheService(ctx, mortgage.id, {
      accountId: account.id,
      rateType: 'fixed',
      rateBasisPoints: 90,
      startDate: OPENING_DATE,
      maturityDate: '2031-01-01',
      amountBorrowedMinor: 50_000_000,
    });
    return mortgage.id;
  });

  await page.goto(`/mortgages/${mortgageId}`);
  const edit = await openTrancheEdit(page, loan);
  // JPY has no minor unit: 50'000'000 yen, not 500'000.00.
  await expect(edit.getByLabel('Amount borrowed')).toHaveValue("50'000'000");
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
});

/** A Mortgage holding one fixed Tranche of a fresh loan Account; returns its id and the Tranche's name. */
async function seedOneTranche(suffix: number): Promise<{ mortgageId: string; tranche: string }> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `One-tranche bank ${suffix}` });
    const loan = `One-tranche loan ${suffix}`;
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'loan',
      importFormat: null,
      name: loan,
      currency: 'CHF',
      openingBalanceMinor: -400_000_00,
      openingDate: OPENING_DATE,
    });
    const realEstate = await createRealEstate(ctx, { name: `Flat ${suffix}` });
    const mortgage = await createMortgage(ctx, {
      name: `Flat ${suffix}`,
      realEstateId: realEstate.id,
    });
    await addTrancheService(ctx, mortgage.id, {
      accountId: account.id,
      rateType: 'fixed',
      rateBasisPoints: 110,
      startDate: OPENING_DATE,
      maturityDate: '2031-01-01',
      amountBorrowedMinor: 400_000_00,
    });
    return { mortgageId: mortgage.id, tranche: loan };
  });
}

test('edits a Mortgage from its header: its name and the Real Estate it is secured on', async ({
  page,
}) => {
  const suffix = Date.now();
  const { mortgageId } = await seedOneTranche(suffix);
  await withServices((ctx) => createRealEstate(ctx, { name: `Chalet ${suffix}` }));

  await page.goto(`/mortgages/${mortgageId}?period=year-to-date`);
  await page.getByRole('link', { name: `Edit Flat ${suffix}`, exact: true }).click();
  const drawer = editDrawer(page, 'Mortgage');
  await expect(drawer.getByLabel('Mortgage name')).toHaveValue(`Flat ${suffix}`);
  await drawer.getByLabel('Mortgage name').fill(`Mountain ${suffix}`);
  await chooseOption(drawer.getByLabel('Real Estate'), `Chalet ${suffix}`);
  await drawer.getByRole('button', { name: 'Save' }).click();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { name: `Mountain ${suffix}`, level: 1 })).toBeVisible();
  await expect(page.getByTestId('page-header')).toContainText(`Secured on Chalet ${suffix}`);
  await expect(page).toHaveURL(/\?period=year-to-date$/);
});

test('a Mortgage naming no Real Estate links to choosing one, and can be renamed without it', async ({
  page,
}) => {
  const suffix = Date.now();
  const { mortgageId } = await seedOneTranche(suffix);
  await withServices((ctx) =>
    ctx.db.query('UPDATE mortgage SET real_estate_id = NULL WHERE id = $1', [mortgageId]),
  );

  await page.goto(`/mortgages/${mortgageId}`);
  const choose = page.getByRole('link', { name: 'Choose the Real Estate it is secured on' });
  await choose.click();
  const drawer = editDrawer(page, 'Mortgage');
  await drawer.getByLabel('Mortgage name').fill(`Unlinked ${suffix}`);
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { name: `Unlinked ${suffix}`, level: 1 })).toBeVisible();

  await choose.click();
  await chooseOption(drawer.getByLabel('Real Estate'), `Flat ${suffix}`);
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByTestId('page-header')).toContainText(`Secured on Flat ${suffix}`);
});

test('deletes a Tranche entered by mistake', async ({ page }) => {
  const { mortgageId, tranche } = await seedOneTranche(Date.now());

  await page.goto(`/mortgages/${mortgageId}`);
  const drawer = await openTrancheEdit(page, tranche);
  page.once('dialog', (dialog) => void dialog.accept());
  await drawer.getByRole('button', { name: 'Delete Tranche' }).click();

  await expect(page.getByText('No Tranche yet.')).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/edit=/);
  await expect(page.getByRole('table', { name: 'Tranches', exact: true })).toHaveCount(0);
});

test('deletes a Mortgage once its Tranches are gone, and says why before', async ({ page }) => {
  const suffix = Date.now();
  const { mortgageId, tranche } = await seedOneTranche(suffix);
  page.on('dialog', (dialog) => void dialog.accept());

  await page.goto(`/mortgages/${mortgageId}`);
  const edit = page.getByRole('link', { name: `Edit Flat ${suffix}`, exact: true });
  await edit.click();
  const drawer = editDrawer(page, 'Mortgage');
  await drawer.getByRole('button', { name: 'Delete Mortgage' }).click();
  await expect(drawer.getByText(/still has 1 Tranche/)).toBeVisible();

  await page.goto(`/mortgages/${mortgageId}`);
  const trancheDrawer = await openTrancheEdit(page, tranche);
  await trancheDrawer.getByRole('button', { name: 'Delete Tranche' }).click();
  await expect(page.getByText('No Tranche yet.')).toBeVisible();

  await edit.click();
  await drawer.getByRole('button', { name: 'Delete Mortgage' }).click();
  await expect(page).toHaveURL(/\/mortgages$/);
  await expect(page.getByRole('link', { name: `Flat ${suffix}`, exact: true })).toHaveCount(0);
});

test('the Mortgages page adds Real Estate from its Add menu; the inline forms are gone', async ({
  page,
}) => {
  const name = `Chalet ${Date.now()}`;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/mortgages');

  const title = (await page.getByRole('heading', { name: 'Mortgages', level: 1 }).boundingBox())!;
  const add = page.getByRole('button', { name: 'Add', exact: true });
  const button = (await add.boundingBox())!;
  expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);
  expect(button.x + button.width, 'at the right edge').toBeGreaterThan(1280 * 0.6);
  await expect(page.getByRole('form', { name: 'New Real Estate' })).toHaveCount(0);
  await expect(page.getByRole('form', { name: 'New Mortgage' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Add' })).toHaveCount(0);

  await add.click();
  await expect(page.getByRole('menuitem')).toHaveText(['Add Mortgage', 'Add Real Estate']);
  await page.getByRole('menuitem', { name: 'Add Real Estate', exact: true }).click();
  await expect(page).toHaveURL(/\/mortgages\?add=real-estate$/);
  const drawer = addDrawer(page, 'Real Estate');
  await drawer.getByLabel('Real Estate name').fill(name);
  await drawer.getByRole('button', { name: 'Add Real Estate' }).click();

  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/mortgages$/);
  await expect(
    page.getByRole('status').filter({ hasText: `Real Estate ${name} added.` }),
  ).toHaveCount(1);
  await openSection(page, name);
  const detail = page.getByRole('region', { name, exact: true });
  await expect(detail.getByText('No Mortgage secured on it.')).toBeVisible();
  await expect(detail.getByRole('link', { name: 'Open Real Estate' })).toHaveAttribute(
    'href',
    /^\/mortgages\/real-estate\/[0-9a-f-]{36}$/,
  );
});

/** A Real Estate worth CHF 1'000'000 under one Mortgage of CHF 700'000: 500'000 in a Tranche. */
async function seedSection(suffix: number): Promise<{ realEstate: string; mortgage: string }> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Section bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'loan',
      importFormat: null,
      name: `Section loan ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: -700_000_00,
      openingDate: OPENING_DATE,
    });
    const realEstate = await createRealEstate(ctx, { name: `Manor ${suffix}` });
    await recordValuation(ctx, realEstate.id, { date: OPENING_DATE, amountMinor: 1_000_000_00 });
    const mortgage = await createMortgage(ctx, {
      name: `Manor loan ${suffix}`,
      realEstateId: realEstate.id,
    });
    await addTrancheService(ctx, mortgage.id, {
      accountId: account.id,
      rateType: 'fixed',
      rateBasisPoints: 125,
      startDate: SARON_START,
      maturityDate: '2040-01-01',
      amountBorrowedMinor: 500_000_00,
    });
    return { realEstate: realEstate.name, mortgage: mortgage.name };
  });
}

test('a Real Estate opens in place into its Mortgages, and the figures turn to its own', async ({
  page,
}) => {
  const seeded = await seedSection(Date.now());
  await page.goto('/mortgages');
  const button = page.getByRole('button', { name: seeded.realEstate, exact: true });
  await expect(button).toHaveAccessibleDescription(
    "Value CHF 1'000'000, Outstanding balance CHF 700'000, Loan-to-value 70.0%",
  );
  await openSection(page, seeded.realEstate);

  await expect(figure(page, 'Equity')).toContainText("CHF 300'000");
  await expect(figure(page, 'Outstanding balance')).toContainText("CHF 700'000");
  await expect(figure(page, 'Loan-to-value')).toContainText('70.0%');
  const detail = page.getByRole('region', { name: seeded.realEstate, exact: true });
  await expect(detail.getByRole('listitem')).toHaveCount(2);
  await expect(detail.getByRole('listitem').first()).toContainText("CHF 500'000");
  await expect(detail.getByRole('listitem').last()).toHaveText(/Not in any Tranche.*CHF 200'000/);

  // The way back from the Mortgage finds it open; Escape and the back button close it.
  await detail.getByRole('link', { name: seeded.mortgage, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: seeded.mortgage })).toBeVisible();
  await page.goBack();
  await expect(detail).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  await expect(page).toHaveURL(/\/mortgages$/);
  await openSection(page, seeded.realEstate);
  await page.goBack();
  await expect(detail).toHaveCount(0);
});

test('on a phone the open Real Estate has the width to itself, with no sideways scroll', async ({
  page,
}) => {
  const seeded = await seedSection(Date.now());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mortgages');
  await openSection(page, seeded.realEstate);

  const detail = page.getByRole('region', { name: seeded.realEstate, exact: true });
  await expect
    .poll(async () => (await detail.boundingBox())!.width, { message: 'the detail is readable' })
    .toBeGreaterThan(240);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('the Add Mortgage drawer keeps the reason a Mortgage could not be created; Esc closes it', async ({
  page,
}) => {
  await page.goto('/mortgages?add=mortgage');
  const drawer = addDrawer(page, 'Mortgage');
  await drawer.getByLabel('Mortgage name').fill(`Nowhere ${Date.now()}`);
  // No Real Estate chosen: the field says so and takes the focus, nothing is sent
  await drawer.getByRole('button', { name: 'Add Mortgage' }).click();
  await expect(drawer.getByLabel('Real Estate')).toBeFocused();
  await expect(drawer.getByText('Choose one.')).toBeVisible();
  // The browser lets the blank choice through only without `required`, so drop it to reach the
  // service's own check.
  await drawer
    .locator('select[name="realEstateId"]')
    .evaluate((select) => select.removeAttribute('required'));
  await drawer.getByRole('button', { name: 'Add Mortgage' }).click();
  await expect(drawer.getByRole('alert')).toBeVisible();
  await expect(drawer).toBeVisible();

  page.once('dialog', (dialog) => void dialog.accept());
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/mortgages$/);
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeFocused();
});

/** A Mortgage with no Tranche yet, and a fresh CHF loan Account in no Mortgage. */
async function seedMortgageAndLoan(
  suffix: number,
): Promise<{ mortgageId: string; mortgage: string; loanId: string; loan: string; bank: string }> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Tranche bank ${suffix}` });
    const loan = `New loan ${suffix}`;
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'loan',
      importFormat: null,
      name: loan,
      currency: 'CHF',
      openingBalanceMinor: -300_000_00,
      openingDate: OPENING_DATE,
    });
    const realEstate = await createRealEstate(ctx, { name: `Loft ${suffix}` });
    const mortgage = await createMortgage(ctx, {
      name: `Loft ${suffix}`,
      realEstateId: realEstate.id,
    });
    return {
      mortgageId: mortgage.id,
      mortgage: mortgage.name,
      loanId: account.id,
      loan,
      bank: bank.name,
    };
  });
}

test('adds a Tranche to the Mortgage from its Add drawer, the Mortgage fixed', async ({ page }) => {
  const { mortgageId, mortgage, loan, bank } = await seedMortgageAndLoan(Date.now());
  await page.goto(`/mortgages/${mortgageId}`);

  await page.getByRole('link', { name: 'Add Tranche' }).click();
  await expect(page).toHaveURL(new RegExp(`/mortgages/${mortgageId}\\?add=tranche$`));
  const drawer = addDrawer(page, 'Tranche');
  const fixedMortgage = drawer.getByLabel('Mortgage', { exact: true });
  await expect(fixedMortgage).toHaveValue(mortgage);
  await expect(fixedMortgage).not.toBeEditable();

  await chooseOption(drawer.getByLabel('Loan Account'), `${loan} · ${bank} (CHF)`);
  await chooseOption(drawer.getByLabel('Rate type'), 'Fixed');
  await drawer.getByLabel('Rate (%)').fill('lots');
  await drawer.getByLabel('Amount borrowed').fill('300000');
  await drawer.getByLabel('Start date', { exact: true }).fill(OPENING_DATE);
  await drawer.getByLabel('Maturity date', { exact: true }).fill('2031-01-01');
  await drawer.getByRole('button', { name: 'Add Tranche' }).click();
  await expect(drawer.getByText('Rate "lots" is not a number')).toHaveRole('alert');
  await expect(drawer).toBeVisible();

  await drawer.getByLabel('Rate (%)').fill('1.10');
  await drawer.getByRole('button', { name: 'Add Tranche' }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/mortgages/${mortgageId}$`));
  await expect(page.getByRole('status').filter({ hasText: `Tranche ${loan} added.` })).toHaveCount(
    1,
  );
  await expect(
    page.getByRole('table', { name: 'Tranches', exact: true }).getByRole('link', {
      name: loan,
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole('form', { name: 'Add a Tranche' })).toHaveCount(0);
});

test('with no loan Account to hold it, the Add Tranche drawer says so and links to adding one', async ({
  page,
}) => {
  const { mortgageId } = await seedMortgageAndLoan(Date.now());
  // Every loan Account this Mortgage could take, archived for the test and restored after.
  const setAside = await withServices(async (ctx) => {
    const ids = (await listTrancheCandidates(ctx, mortgageId)).map((account) => account.id);
    for (const id of ids) await archiveAccount(ctx, id);
    return ids;
  });
  try {
    await page.goto(`/mortgages/${mortgageId}?add=tranche`);
    const drawer = addDrawer(page, 'Tranche');
    await expect(drawer.getByText('No loan Account is free to hold a Tranche')).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'Add Account' })).toHaveAttribute(
      'href',
      '/accounts?kind=loan&add=account',
    );
    await expect(drawer.getByRole('button', { name: 'Add Tranche' })).toHaveCount(0);

    await drawer.getByRole('button', { name: 'Cancel' }).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/mortgages/${mortgageId}$`));
  } finally {
    await withServices((ctx) => restoreAccounts(ctx, setAside));
  }
});

test('adds a Valuation to the Real Estate from its Add drawer, the Real Estate fixed', async ({
  page,
}) => {
  const name = `Villa ${Date.now()}`;
  const realEstate = await withServices((ctx) => createRealEstate(ctx, { name }));
  await page.goto(`/mortgages/real-estate/${realEstate.id}?date=2025-01-01`);
  await expect(page.getByRole('form', { name: 'Add a Valuation' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Add Valuation' }).click();
  await expect(page).toHaveURL(/\?date=2025-01-01&add=valuation$/);
  const drawer = addDrawer(page, 'Valuation');
  const fixedRealEstate = drawer.getByLabel('Real Estate', { exact: true });
  await expect(fixedRealEstate).toHaveValue(name);
  await expect(fixedRealEstate).not.toBeEditable();

  await drawer.getByLabel('Date', { exact: true }).fill('2024-06-30');
  await drawer.getByLabel('Valuation (CHF)').fill('much');
  await drawer.getByRole('button', { name: 'Add Valuation' }).click();
  await expect(drawer.getByText('Valuation "much" is not a number')).toHaveRole('alert');
  await expect(drawer).toBeVisible();

  await drawer.getByLabel('Valuation (CHF)').fill('1500000');
  await drawer.getByRole('button', { name: 'Add Valuation' }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\?date=2025-01-01$/);
  await expect(
    page.getByRole('status').filter({ hasText: /^Valuation of .+ added\.$/ }),
  ).toHaveCount(1);
  await expect(page.getByRole('table', { name: 'Valuations' })).toContainText("1'500'000");
  await expect(page.getByRole('group', { name: 'Value on' })).toContainText("1'500'000");
});

test('edits and deletes a Valuation from the icon buttons on its line', async ({ page }) => {
  const realEstate = await withServices(async (ctx) => {
    const created = await createRealEstate(ctx, { name: `Barn ${Date.now()}` });
    await recordValuation(ctx, created.id, { date: '2024-06-30', amountMinor: 900_000_00 });
    return created;
  });
  await page.goto(`/mortgages/real-estate/${realEstate.id}`);
  const valuations = page.getByRole('table', { name: 'Valuations' });

  await valuations
    .getByLabel(/^Edit the Valuation of /)
    .and(page.locator('summary'))
    .click();
  await valuations.getByLabel('Valuation (CHF)').fill('950000');
  await valuations.getByRole('button', { name: 'Save Valuation' }).click();
  await expect(valuations).toContainText("950'000");

  page.once('dialog', (dialog) => void dialog.accept());
  await valuations.getByRole('button', { name: /^Delete the Valuation of / }).click();
  await expect(valuations).toHaveCount(0);
});

test('renames, then deletes a Real Estate from its Edit drawer', async ({ page }) => {
  const suffix = Date.now();
  const { id } = await withServices((ctx) => createRealEstate(ctx, { name: `Shed ${suffix}` }));
  await page.goto(`/mortgages/real-estate/${id}?date=2025-01-01`);

  const edit = page.getByRole('link', { name: /^Edit / });
  await edit.click();
  const editing = page.getByRole('dialog', { name: 'Edit Real Estate' });
  await editing.getByLabel('Real Estate name').fill(`Cabin ${suffix}`);
  await editing.getByRole('button', { name: 'Save' }).click();
  await expect(editing).toBeHidden();
  await expect(page.getByRole('heading', { name: `Cabin ${suffix}`, level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\?date=2025-01-01$/);

  await edit.click();
  page.once('dialog', (dialog) => void dialog.accept());
  await editing.getByRole('button', { name: 'Delete Real Estate' }).click();
  await expect(page.getByRole('heading', { name: 'Mortgages', level: 1 })).toBeVisible();
  await expect(page.getByText(`Cabin ${suffix}`)).toHaveCount(0);
});
