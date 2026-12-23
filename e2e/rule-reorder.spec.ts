import { expect, test, type Page } from '@playwright/test';
import { createPayee } from '../src/server/services/payees';
import { createRule } from '../src/server/services/rules';
import { withServices } from './support/services';
import { WIDE } from './support/transactions';

/*
 * Moving a Rule in the run order glides the moved Rules to their new places in the flow
 * (ADR-0051), and nothing else moves them: picking a Rule leaves every row where it is.
 */

const SETTLE_MS = 1000;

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

/** Every distinct top the Rule's row was painted at while `action` ran, in order. */
async function topsDuring(
  page: Page,
  rule: Rule,
  action: () => Promise<unknown>,
): Promise<number[]> {
  const recorder = await page.evaluateHandle((id) => {
    const row = document.querySelector(`li[data-rule-id="${id}"]`)!;
    const recording = { tops: [] as number[], isOn: true };
    const record = () => {
      const top = (row as HTMLElement).getBoundingClientRect().top + window.scrollY;
      if (recording.tops.at(-1) !== top) recording.tops.push(top);
      if (recording.isOn) requestAnimationFrame(record);
    };
    record();
    return recording;
  }, rule.id);
  await action();
  // Longer than the spring takes to settle.
  await page.waitForTimeout(SETTLE_MS);
  return recorder.evaluate((recording) => {
    recording.isOn = false;
    return recording.tops;
  });
}

test('moving a Rule glides it and its neighbour to their new places', async ({ page }) => {
  await page.setViewportSize(WIDE);
  const { first, second } = await seedRules('glide');
  await page.goto(`/rules?rule=${second.id}`);
  await expect(page.getByRole('article', { name: second.name })).toBeVisible();

  const tops = await topsDuring(page, second, () => moveUp(page, second));

  expect(await runNumber(page, second.name)).toBeLessThan(await runNumber(page, first.name));
  // It ends higher, having been painted on the way there.
  expect(tops.at(-1)!).toBeLessThan(tops[0]!);
  expect(tops.length).toBeGreaterThan(2);
  // The save's answer brings the order already shown, so nothing jumps back or away.
  await page.reload();
  expect(await runNumber(page, second.name)).toBeLessThan(await runNumber(page, first.name));
});

test('picking a Rule moves nothing in the flow', async ({ page }) => {
  await page.setViewportSize(WIDE);
  const { first, second } = await seedRules('select');
  await page.goto(`/rules?rule=${second.id}`);
  await expect(page.getByRole('article', { name: second.name })).toBeVisible();

  const tops = await topsDuring(page, second, async () => {
    await rulesList(page)
      .getByRole('listitem')
      .filter({ hasText: first.name })
      .getByRole('link')
      .click();
    await expect(page.getByRole('article', { name: first.name })).toBeVisible();
  });

  expect(tops).toHaveLength(1);
});

test('under reduced motion, moving a Rule swaps the order instantly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(WIDE);
  const { first, second } = await seedRules('reduced');
  await page.goto(`/rules?rule=${second.id}`);
  await expect(page.getByRole('article', { name: second.name })).toBeVisible();

  const tops = await topsDuring(page, second, () => moveUp(page, second));

  expect(await runNumber(page, second.name)).toBeLessThan(await runNumber(page, first.name));
  expect(tops).toHaveLength(2);
});
