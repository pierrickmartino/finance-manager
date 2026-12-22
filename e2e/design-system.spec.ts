import { expect, test, type Locator, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { SIGNED_OUT } from './support/auth';
import {
  focusOutline,
  pageColours,
  textColour,
  textContrastFailures,
  tokenColour,
} from './support/contrast';
import {
  applyNoBackdropFilterFallback,
  blurringCount,
  emulateReducedTransparency,
  fillOf,
  filledRegions,
  isPageGlowDrawn,
} from './support/surfaces';
import { colourReader } from './support/colour-reader';
import { openMoreFilters } from './support/transactions';
import { withServices } from './support/services';

/*
 * The design system's colours and surfaces (spec #239, ADR-0017, ADR-0027), checked on the app's
 * real pages as the browser computes them: every page is dark whatever the system theme, its
 * text passes AA on what is behind it, containers are opaque in a hairline rule with no glow,
 * only floating layers let the page through, and the focus outline passes on the page, a card
 * and the Bulk edit dock. Token values are never named here, so a retune is checked, not restated.
 */

/** An Account with two manual Transactions, so the list has rows to tick. Names are unique. */
async function seedTransactions(): Promise<string> {
  const suffix = Date.now();
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Design bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Design account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2024-01-01',
    });
    for (const [day, amountMinor] of [
      ['2025-01-02', -12_50],
      ['2025-01-03', 2_000_00],
    ] as const) {
      await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: day,
        amountMinor,
        description: `Design item ${day}`,
      });
    }
    return account.id;
  });
}

/** The 10th of the month `back` months before this one, from the Swiss date. */
function inMonthBefore(back: number): string {
  const [year, month] = swissToday().split('-').map(Number) as [number, number];
  const index = year * 12 + (month - 1) - back;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-10`;
}

/**
 * Four months of classified income and spending, so Analytics draws every Card with words on
 * its marks: the heatmap's shades and the insight card.
 */
async function seedFlow(): Promise<void> {
  const suffix = Date.now();
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Flow bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Flow account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const income = await createCategoryGroup(ctx, { name: `In ${suffix}`, type: 'income' });
    const living = await createCategoryGroup(ctx, { name: `Out ${suffix}`, type: 'expense' });
    const salary = await createCategory(ctx, { groupId: income.id, name: 'Salary' });
    const rent = await createCategory(ctx, { groupId: living.id, name: 'Rent' });
    const food = await createCategory(ctx, { groupId: living.id, name: 'Food' });
    for (const back of [0, 1, 2, 3]) {
      for (const [amountMinor, category] of [
        [5000_00, salary],
        [-(1000_00 + back * 150_00), rent],
        [-(120_00 + back * 90_00), food],
      ] as const) {
        const transaction = await createManualTransaction(ctx, {
          accountId: account.id,
          bookingDate: inMonthBefore(back),
          amountMinor,
          description: `Flow ${back} ${category.name}`,
        });
        await editClassification(ctx, transaction.id, { categoryId: category.id });
      }
    }
  });
}

/** Analytics' overview tiles: Net worth, the insight, Recent transactions. */
const OVERVIEW_TILES = ['overview-headline', 'overview-insight', 'overview-recent'].map(
  (id) => `section[aria-labelledby="${id}"]`,
);

/** Analytics with every Card drawn, the ones with words on their marks among them. */
async function openAnalytics(page: Page): Promise<void> {
  await page.goto('/analytics');
  await expect(page.getByRole('table', { name: 'Profit per interval' }).first()).toBeVisible();
  await expect(page.locator(OVERVIEW_TILES[1]!)).toBeVisible();
  await expect(page.locator(`${OVERVIEW_TILES[2]!} li a`).first()).toBeVisible();
}

/** The Transactions list of a seeded Account, with a row ticked so the Bulk edit dock is open. */
async function openListWithDock(page: Page): Promise<Locator> {
  const accountId = await seedTransactions();
  await page.goto(`/transactions?accountId=${accountId}`);
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await page.waitForLoadState('networkidle');
  await rows.first().getByRole('checkbox').check();
  const dock = page.getByRole('region', { name: 'Bulk edit' });
  await expect(dock).toContainText('1 selected');
  return dock;
}

/** Analytics' sections that stand on the page with no tile: the Key figures' row, the statement. */
function unframedSections(page: Page): Locator[] {
  return [
    page.getByRole('region', { name: 'Key figures' }),
    page.getByRole('region', { name: 'Key figures' }).getByRole('group', { name: 'Net worth' }),
    page.getByRole('region', { name: 'Profit and loss', exact: true }),
  ];
}

/** Opens the Banks page's Add drawer (ADR-0046) and waits for it to rise. */
async function openAddBankDrawer(page: Page): Promise<Locator> {
  await page.goto('/banks');
  await page.getByRole('link', { name: 'Add Bank' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add Bank' });
  await expect(drawer).toBeVisible();
  return drawer;
}

/**
 * One page the design system is checked on. Containers (cards, tiles) are opaque in a hairline
 * rule, flat and without glow; floating layers let the blurred page through; inputs and table
 * rows are solid.
 */
interface DesignPage {
  name: string;
  open: (page: Page) => Promise<unknown>;
  /** A page of tiles, as Analytics is. */
  tiles?: {
    /** Tiles that must be among them. */
    expected: (page: Page) => Locator[];
    /** How many tiles there are at least. */
    atLeast: (page: Page) => Promise<number>;
  };
  /** Sections ruled on the page itself, with no fill of their own: no tile, no card. */
  unframed?: (page: Page) => Locator[];
  /** Other containers, each found by something inside it. */
  containers?: (page: Page) => Locator[];
  /** Floating layers open on the page (the Bulk edit dock), each found by something inside it. */
  floating?: (page: Page) => Locator[];
  /** Inputs and table rows: opaque, with a fill of their own. */
  solid?: (page: Page) => Locator[];
  /** Text measured on a gradient's fill (the Net worth tile's), so it is known to be checked. */
  textOverGradient?: string;
  /** How many texts must be measured at least, for a view with few words (default 10). */
  minTextsMeasured?: number;
}

const PAGES: DesignPage[] = [
  {
    name: 'Analytics',
    open: openAnalytics,
    tiles: {
      expected: (page) => [page.locator(OVERVIEW_TILES[1]!), page.locator(OVERVIEW_TILES[2]!)],
      // The insight and Recent transactions, then a section per Card (four, ADR-0030).
      atLeast: async () => 6,
    },
    unframed: unframedSections,
  },
  {
    name: 'the Transactions list with the Bulk edit dock open',
    open: openListWithDock,
    containers: (page) => [
      page.getByRole('table', { name: 'Transactions' }),
      page.getByRole('form', { name: 'Search Transactions' }),
    ],
    floating: (page) => [page.getByRole('button', { name: 'Clear selection' })],
    solid: (page) => [
      page.getByRole('table', { name: 'Transactions' }).locator('tbody tr').first(),
      page.getByRole('textbox', { name: 'Search' }),
    ],
  },
  {
    name: 'the Add drawer on the Banks page',
    open: openAddBankDrawer,
    floating: (page) => [page.getByRole('dialog', { name: 'Add Bank' })],
    solid: (page) => [page.getByRole('textbox', { name: 'Bank name' })],
    // Only the drawer is read while it is open (the page behind is hidden from assistive tech).
    minTextsMeasured: 5,
  },
  {
    name: 'Settings',
    open: (page) => page.goto('/settings'),
    containers: (page) => [page.getByText('Number format', { exact: true })],
  },
];

/** Relative luminance under which the page reads as deep, and over which text reads light. */
const DEEP = 0.02;
const LIGHT = 0.7;
/** Enough text measured that a page which failed to draw would not pass unnoticed. */
const MIN_TEXTS_MEASURED = 10;
/** A floating layer's fill: see-through, yet enough of it that the text on it reads. */
const MIN_FLOATING_ALPHA = 0.5;
/** A container's edge: one hairline. */
const HAIRLINE = '1px';

/** Waits until nothing is still loading or animating in, so colours are the settled ones. */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.waitForFunction(() => document.getAnimations().length === 0);
}

test.beforeAll(seedFlow);

/** A container: opaque, in a hairline edge, flat, with nothing blurred or glowing. */
async function expectContainer(target: Locator, what: string): Promise<void> {
  const fill = await fillOf(target);
  expect(fill.alpha, `${what} is opaque`).toBe(1);
  expect(fill.isBlurred, `${what} blurs nothing`).toBe(false);
  expect(fill.hasInnerGlow, `${what} does not glow`).toBe(false);
  expect(fill.hasShadow, `${what} casts no shadow`).toBe(false);
  expect(fill.borderWidth, `${what} is edged in a hairline`).toBe(HAIRLINE);
}

for (const {
  name,
  open,
  tiles,
  unframed,
  containers,
  floating,
  solid,
  textOverGradient,
  minTextsMeasured = MIN_TEXTS_MEASURED,
} of PAGES) {
  test(`${name} stays dark with a light system theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await open(page);

    const colours = await pageColours(page);
    expect(colours.colorScheme).toBe('dark');
    expect(colours.background).toBeLessThan(DEEP);
    expect(colours.text).toBeGreaterThan(LIGHT);
  });

  test(`the text on ${name} passes AA on its background`, async ({ page }) => {
    await open(page);
    await settle(page);

    const { failures, measured, overImage } = await textContrastFailures(page);

    expect(measured).toBeGreaterThan(minTextsMeasured);
    expect(failures).toEqual([]);
    if (textOverGradient) expect(overImage.join('\n')).toContain(textOverGradient);
  });

  test(`containers on ${name} are opaque and flat, only floating layers see through`, async ({
    page,
  }) => {
    await open(page);
    await settle(page);

    if (tiles) {
      for (const tile of tiles.expected(page)) {
        for (const each of await tile.all()) await expectContainer(each, 'a tile');
      }
      // No tile stands out by a glow or a shadow: hierarchy comes from type and space.
      const regions = await filledRegions(page);
      expect(
        regions.length,
        regions.map((region) => region.name).join(', '),
      ).toBeGreaterThanOrEqual(await tiles.atLeast(page));
      for (const region of regions) {
        expect(region.isBlurred, `${region.name} blurs nothing`).toBe(false);
        expect(region.hasShadow, `${region.name} is flat`).toBe(false);
      }
    }
    for (const section of unframed?.(page) ?? []) {
      const fill = await fillOf(section, { isOwn: true });
      expect(fill.alpha, 'an unframed section has no fill').toBe(0);
      expect(fill.hasShadow, 'an unframed section is flat').toBe(false);
    }
    for (const container of containers?.(page) ?? [])
      await expectContainer(container, 'a container');
    for (const layer of floating?.(page) ?? []) {
      const fill = await fillOf(layer);
      expect(fill.alpha, 'a floating layer is see-through').toBeLessThan(1);
      expect(fill.alpha, 'a floating layer still has a fill').toBeGreaterThan(MIN_FLOATING_ALPHA);
      expect(fill.isBlurred, 'a floating layer blurs the page').toBe(true);
    }
    // Only the floating layers blur anything.
    expect(await blurringCount(page)).toBe(floating?.(page).length ?? 0);
    for (const part of solid?.(page) ?? []) {
      const fill = await fillOf(part, { isOwn: true });
      expect(fill.alpha, 'inputs and rows are opaque').toBe(1);
      expect(fill.isBlurred).toBe(false);
    }
    expect(await isPageGlowDrawn(page), 'no glow behind the page').toBe(false);
  });

  test(`under reduced transparency, floating layers on ${name} are opaque`, async ({ page }) => {
    await emulateReducedTransparency(page);
    await open(page);
    await settle(page);

    expect(
      await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches),
    ).toBe(true);
    for (const layer of floating?.(page) ?? []) {
      expect((await fillOf(layer)).alpha, 'a floating layer is opaque').toBe(1);
    }
    expect(await blurringCount(page), 'nothing blurs the page').toBe(0);
  });

  test(`the text on ${name} passes AA on the opaque fallback surface`, async ({ page }) => {
    await emulateReducedTransparency(page);
    await open(page);
    await settle(page);

    const { failures, measured, overImage } = await textContrastFailures(page);

    expect(measured).toBeGreaterThan(minTextsMeasured);
    expect(failures).toEqual([]);
    if (textOverGradient) expect(overImage.join('\n')).toContain(textOverGradient);
  });
}

test('the sign-in page is dark too', async ({ browser }) => {
  const context = await browser.newContext({ storageState: SIGNED_OUT, colorScheme: 'light' });
  const page = await context.newPage();
  await page.goto('/login');

  const colours = await pageColours(page);
  expect(colours.colorScheme).toBe('dark');
  expect(colours.background).toBeLessThan(DEEP);
  expect(colours.text).toBeGreaterThan(LIGHT);
  expect((await textContrastFailures(page)).failures).toEqual([]);
  await context.close();
});

/** Focuses `target` from the keyboard (Tab first, so the browser shows :focus-visible). */
async function keyboardFocus(page: Page, target: Locator): Promise<void> {
  await page.keyboard.press('Tab');
  await target.focus();
}

test('the focus outline passes AA on the page, on a card and on the Bulk edit dock', async ({
  page,
}) => {
  const dock = await openListWithDock(page);
  const targets = {
    'the page': page.getByRole('link', { name: 'Settings' }),
    'a card': page.getByRole('table', { name: 'Transactions' }).getByRole('checkbox').last(),
    'the dock': dock.getByRole('button', { name: 'Category' }),
  };

  const outlines = new Set<string>();
  for (const [where, target] of Object.entries(targets)) {
    await keyboardFocus(page, target);
    const { isFocusVisible, outline, failure } = await focusOutline(target);
    expect(isFocusVisible, `focus shows on ${where}`).toBe(true);
    expect(failure, `outline on ${where}`).toBeNull();
    outlines.add(outline);
  }
  // One focus style everywhere: the accent.
  expect(outlines.size).toBe(1);
});

test("the sidebar marks the current page's link in the accent, as the drawer does", async ({
  page,
}) => {
  await page.goto('/settings');
  const link = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Analytics' });
  await page.goto('/analytics');
  await expect(link).toHaveAttribute('aria-current', 'page');

  const accent = await tokenColour(page, 'accent-ink');
  expect(await textColour(link)).toBe(accent);
  expect((await fillOf(link, { isOwn: true })).alpha, 'a solid tint behind it').toBe(1);

  await page.setViewportSize(NARROW);
  await page.getByRole('button', { name: 'Open menu' }).click();
  const current = page.getByRole('dialog', { name: 'Menu' }).locator('[aria-current="page"]');
  expect(await textColour(current)).toBe(accent);
});

/** A phone's viewport, where the sidebar gives way to the drawer. */
const NARROW = { width: 390, height: 844 };

/** Opens the drawer on a phone and reads its fill. */
async function openDrawer(page: Page): Promise<Locator> {
  await page.setViewportSize(NARROW);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Open menu' }).click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await expect(drawer).toBeVisible();
  return drawer;
}

/** The drawer's backdrop, which dims the page behind it. */
function drawerBackdrop(page: Page): Locator {
  return page.getByRole('button', { name: 'Close menu' });
}

test('the mobile drawer is opaque over a dimmed, blurred page', async ({ page }) => {
  const drawer = await openDrawer(page);
  const panel = await fillOf(drawer, { isOwn: true });
  const backdrop = await fillOf(drawerBackdrop(page), { isOwn: true });

  expect(panel.alpha, 'the panel is opaque').toBe(1);
  expect(panel.isBlurred).toBe(false);
  expect(backdrop.alpha, 'the backdrop dims the page').toBeLessThan(1);
  expect(backdrop.isBlurred, 'the backdrop blurs the page').toBe(true);
  expect((await textContrastFailures(page)).failures).toEqual([]);
});

test('under reduced transparency, the mobile drawer is opaque and nothing blurs', async ({
  page,
}) => {
  await emulateReducedTransparency(page);
  const fill = await fillOf(await openDrawer(page), { isOwn: true });

  expect(fill.alpha, 'opaque').toBe(1);
  expect(await blurringCount(page), 'nothing blurs the page').toBe(0);
  expect((await textContrastFailures(page)).failures).toEqual([]);
});

test('without backdrop-filter support, the Bulk edit dock is opaque', async ({ page }) => {
  const dock = await openListWithDock(page);
  await settle(page);

  expect(
    await applyNoBackdropFilterFallback(page),
    'the stylesheet has a fallback',
  ).toBeGreaterThan(0);

  expect((await fillOf(dock.getByRole('button', { name: 'Clear selection' }))).alpha).toBe(1);
  expect(await blurringCount(page)).toBe(0);
});

/** The Add drawer's backdrop, which dims the page behind it. */
function addDrawerBackdrop(page: Page): Locator {
  return page.locator('[data-slot="drawer-overlay"]');
}

/** The colour tokens a control or a surface may take (`globals.css`), by name. */
const UI_TOKENS = [
  'paper',
  'surface',
  'sunken',
  'rule',
  'rule-strong',
  'faint',
  'muted',
  'ink-soft',
  'ink',
  'ink-hover',
  'accent',
  'accent-ink',
  'accent-tint',
  'negative',
];

/**
 * The colours (text, fill, edge) drawn in `root`, and in the element `alsoSelector` finds, that
 * are not a token's (`UI_TOKENS`) at some opacity: a shadcn default would show here.
 */
async function coloursOffToken(
  page: Page,
  root: Locator,
  alsoSelector?: string,
): Promise<{ used: number; offToken: { what: string; colour: string }[] }> {
  // A colour's red, green and blue; a token mixed toward transparent rounds them by a step or two.
  const rgb = (rgba: string) =>
    rgba
      .match(/\d+(\.\d+)?/g)!
      .slice(0, 3)
      .map(Number);
  const tokens = await Promise.all(
    UI_TOKENS.map(async (name) => rgb(await tokenColour(page, name))),
  );
  const isToken = (colour: string) =>
    tokens.some((token) => rgb(colour).every((channel, i) => Math.abs(channel - token[i]!) <= 2));
  const reader = await colourReader(page);
  const used = await root.evaluate(
    (root, { reader, alsoSelector }) => {
      const colours: { what: string; colour: string }[] = [];
      const also = alsoSelector ? [document.querySelector(alsoSelector)!] : [];
      for (const element of [...also, root, ...root.querySelectorAll('*')]) {
        const style = getComputedStyle(element);
        const what = `${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''}`;
        for (const property of ['color', 'backgroundColor', 'borderTopColor'] as const) {
          const value = style[property];
          if (property === 'borderTopColor' && style.borderTopWidth === '0px') continue;
          if (reader.alpha(value) === 0) continue;
          colours.push({ what: `${what} ${property}`, colour: reader.rgba(value) });
        }
      }
      return colours;
    },
    { reader, alsoSelector },
  );
  return { used: used.length, offToken: used.filter(({ colour }) => !isToken(colour)) };
}

test('the Add drawer is a floating layer over the dimmed page, drawn in the tokens only', async ({
  page,
}) => {
  const drawer = await openAddBankDrawer(page);
  await settle(page);

  const panel = await fillOf(drawer, { isOwn: true });
  expect(panel.alpha, 'the sheet is see-through').toBeLessThan(1);
  expect(panel.alpha, 'the sheet still has a fill').toBeGreaterThan(MIN_FLOATING_ALPHA);
  expect(panel.isBlurred, 'the sheet blurs the page').toBe(true);
  expect(panel.hasShadow, 'the sheet floats').toBe(true);
  const backdrop = await fillOf(addDrawerBackdrop(page), { isOwn: true });
  expect(backdrop.alpha, 'the backdrop dims the page').toBeLessThan(1);
  expect(backdrop.alpha).toBeGreaterThan(0);
  expect(backdrop.isBlurred, 'the backdrop does not blur').toBe(false);

  // Every colour in the drawer and its backdrop is a token's, at some opacity: no shadcn default.
  const { used, offToken } = await coloursOffToken(page, drawer, '[data-slot="drawer-overlay"]');
  expect(used).toBeGreaterThan(10);
  expect(offToken).toEqual([]);
});

test('the Category field and its list are drawn in the tokens only', async ({ page }) => {
  const accountId = await seedTransactions();
  await page.goto(`/transactions?accountId=${accountId}`);
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await rows.first().getByRole('link').first().click();
  const form = page.locator('dialog[open]').getByRole('form', { name: 'Classification' });
  const field = form.getByLabel(/^Category/);
  await field.click();
  const picker = form.getByRole('dialog', { name: 'Choose a Category' });
  await expect(picker.getByRole('option').first()).toBeVisible();
  // A highlighted option, so its fill is checked too.
  await page.keyboard.press('ArrowDown');
  await settle(page);

  const panel = await fillOf(picker, { isOwn: true });
  expect(panel.alpha, 'the list floats over the drawer').toBeGreaterThan(MIN_FLOATING_ALPHA);
  expect(panel.hasShadow, 'the list floats').toBe(true);
  for (const target of [field, picker]) {
    const { used, offToken } = await coloursOffToken(page, target);
    expect(used).toBeGreaterThan(1);
    expect(offToken).toEqual([]);
  }
});

test('a choice field, the filters and the Classification are drawn in the tokens only', async ({
  page,
}) => {
  const accountId = await seedTransactions();
  await page.goto(`/transactions?accountId=${accountId}`);
  const search = await openMoreFilters(page);
  await search.getByLabel('Account', { exact: true }).click();
  const list = page.getByRole('listbox');
  await expect(list.getByRole('option').first()).toBeVisible();
  // A highlighted option, so its fill is checked too.
  await page.keyboard.press('ArrowDown');
  await settle(page);
  const panel = await fillOf(list, { isOwn: true });
  expect(panel.hasShadow, 'the list floats').toBe(true);
  // While the list is open the rest of the page is hidden from assistive technology: check it,
  // then the filters once it closes.
  for (const target of [list, search]) {
    const { used, offToken } = await coloursOffToken(page, target);
    expect(used).toBeGreaterThan(1);
    expect(offToken).toEqual([]);
    if (target === list) await page.keyboard.press('Escape');
  }

  await page.goto(`/transactions?accountId=${accountId}`);
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await rows.first().getByRole('link').first().click();
  const form = page.locator('dialog[open]').getByRole('form', { name: 'Classification' });
  await expect(form.getByLabel('Notes')).toBeVisible();
  await settle(page);
  const { used, offToken } = await coloursOffToken(page, form);
  expect(used).toBeGreaterThan(5);
  expect(offToken).toEqual([]);
});

test('the Add drawer rises with the navigation motion, and under reduced motion is simply there', async ({
  page,
}) => {
  await page.goto('/banks');
  await page.getByRole('link', { name: 'Add Bank' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add Bank' });
  const durations = await drawer.evaluate((element) =>
    element.getAnimations().map((animation) => animation.effect?.getComputedTiming().duration),
  );
  // The token as the page computes it, in milliseconds (the browser may write it in seconds).
  const navigation = await page.evaluate(() => {
    const value = getComputedStyle(document.documentElement)
      .getPropertyValue('--motion-duration-nav')
      .trim();
    return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000;
  });
  expect(durations, 'it slides up as a navigation moves').toEqual([navigation]);
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toBeHidden();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('link', { name: 'Add Bank' }).click();
  await expect(drawer).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length), 'nothing moves').toBe(0);
  const box = (await drawer.boundingBox())!;
  expect(Math.round(box.y + box.height), 'already in place').toBe(page.viewportSize()!.height);
});

test('the focus outline passes AA in the Add drawer', async ({ page }) => {
  const drawer = await openAddBankDrawer(page);
  await settle(page);
  const target = drawer.getByRole('button', { name: 'Cancel' });
  await keyboardFocus(page, target);

  const { isFocusVisible, failure } = await focusOutline(target);
  expect(isFocusVisible).toBe(true);
  expect(failure).toBeNull();
});

/** Opens the Transactions filters' From date on its Calendar, on a known month. */
async function openFromCalendar(page: Page): Promise<Locator> {
  await page.goto('/transactions');
  const search = await openMoreFilters(page);
  await search.getByLabel('From', { exact: true }).fill('15.10.2025');
  await search.getByRole('button', { name: 'From on a calendar' }).click();
  const calendar = page.getByRole('dialog', { name: 'From on a calendar' });
  await expect(calendar).toBeVisible();
  return calendar;
}

test("the date field's Calendar is a floating layer drawn in the tokens only", async ({ page }) => {
  const calendar = await openFromCalendar(page);
  await settle(page);
  // Hovered, a day shows its hover fill too
  await calendar.getByRole('button', { name: /October 20th, 2025/ }).hover();

  const panel = await fillOf(calendar, { isOwn: true });
  expect(panel.alpha, 'the panel still has a fill').toBeGreaterThan(MIN_FLOATING_ALPHA);
  expect(panel.isBlurred, 'the panel blurs the page').toBe(true);
  expect(panel.hasShadow, 'the panel floats').toBe(true);

  // The chosen day, the hovered one, the outside days, the weekdays, the month steps: tokens only
  const { used, offToken } = await coloursOffToken(page, calendar);
  expect(used).toBeGreaterThan(30);
  expect(offToken).toEqual([]);

  const { failures, measured } = await textContrastFailures(page);
  expect(measured).toBeGreaterThan(MIN_TEXTS_MEASURED);
  expect(failures).toEqual([]);
});
