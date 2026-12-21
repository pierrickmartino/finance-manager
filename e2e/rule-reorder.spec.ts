import { expect, test, type Page } from '@playwright/test';
import { createPayee } from '../src/server/services/payees';
import { createRule } from '../src/server/services/rules';
import { withServices } from './support/services';
import { WIDE } from './support/transactions';
import { viewTransitionMotionDuring } from './support/view-transitions';

/*
 * Moving a Rule in the run order glides the moved Rules to their new places (ADR-0012), and
 * nothing else in the list moves: selecting a Rule swaps instantly.
 */

/** Two Rules setting one Payee, so they share a group; returns their ids, first one first. */
async function seedRules(label: string): Promise<{ first: Rule; second: Rule }> {
  const suffix = `${label} ${Date.now()}`;
  return withServices(async (ctx) => {
    const payee = await createPayee(ctx, `Reorder payee ${suffix}`);
    const make = async (name: string): Promise<Rule> => {
      const rule = await createRule(ctx, {
        name,
        // Matches no other test's imports.
        conditions: [
          { type: 'text', field: 'description', operator: 'equals', value: `none ${suffix}` },
        ],
        actions: { payeeId: payee.id },
      });
      return { id: rule.id, name };
    };
    const first = await make(`Reorder first ${suffix}`);
    const second = await make(`Reorder second ${suffix}`);
    return { first, second };
  });
}

interface Rule {
  id: string;
  name: string;
}

function rulesList(page: Page) {
  return page.getByRole('navigation', { name: 'Rules list' });
}

async function runNumber(page: Page, name: string): Promise<number> {
  const text = await rulesList(page)
    .locator('li[data-rule-id]', { hasText: name })
    .getByTitle('Run order', { exact: true })
    .textContent();
  return Number(text?.replace('#', ''));
}

async function moveUp(page: Page, rule: Rule): Promise<void> {
  await page.getByRole('button', { name: `Move ${rule.name} up` }).click();
  await expect(rulesList(page)).toHaveAttribute('aria-busy', 'false');
}

test('moving a Rule glides it and its neighbour to their new places', async ({ page }) => {
  await page.setViewportSize(WIDE);
  const { first, second } = await seedRules('glide');
  await page.goto(`/rules?rule=${second.id}`);
  await expect(page.getByRole('article', { name: second.name })).toBeVisible();

  const moving = await viewTransitionMotionDuring(page, async () => {
    await moveUp(page, second);
    await expect
      .poll(async () => (await runNumber(page, second.name)) < (await runNumber(page, first.name)))
      .toBe(true);
  });

  const groups = moving.map((animation) => animation.pseudoElement);
  expect(groups).toContain(`::view-transition-group(rule-${second.id})`);
  expect(groups).toContain(`::view-transition-group(rule-${first.id})`);
  expect(groups.filter((name) => name.includes('(root)'))).toEqual([]);
});

test('selecting a Rule moves nothing in the list', async ({ page }) => {
  await page.setViewportSize(WIDE);
  const { first, second } = await seedRules('select');
  await page.goto(`/rules?rule=${second.id}`);
  await expect(page.getByRole('article', { name: second.name })).toBeVisible();

  const selecting = await viewTransitionMotionDuring(page, async () => {
    await rulesList(page)
      .getByRole('listitem')
      .filter({ hasText: first.name })
      .getByRole('link')
      .click();
    await expect(page.getByRole('article', { name: first.name })).toBeVisible();
  });

  expect(selecting).toEqual([]);
});

test('under reduced motion, moving a Rule swaps the order instantly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(WIDE);
  const { first, second } = await seedRules('reduced');
  await page.goto(`/rules?rule=${second.id}`);
  await expect(page.getByRole('article', { name: second.name })).toBeVisible();

  const moving = await viewTransitionMotionDuring(page, async () => {
    await moveUp(page, second);
    await expect
      .poll(async () => (await runNumber(page, second.name)) < (await runNumber(page, first.name)))
      .toBe(true);
  });

  expect(moving).toEqual([]);
});
