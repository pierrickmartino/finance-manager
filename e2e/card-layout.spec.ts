import { expect, test } from '@playwright/test';
import {
  card,
  containerType,
  failedCard,
  ringListPlacement,
  whileCardQueriesWait,
} from './support/card-layout';
import { seedPurchase } from './support/analytics';

/**
 * A Card lays out from its own width, not the window's (spec #93, #252–#255): the ring's list,
 * and its placeholder and error boundary alike. Every check is on measured
 * boxes or computed styles.
 */

test("Spending by Category's ring lays out from its Card's width: list beside on a wide Card, below on a phone", async ({
  page,
}) => {
  await seedPurchase(Date.now());
  const spending = card(page, 'Spending by Category');

  // A third of a 1920px window is past the Card's `@md` (28rem); a third of 1280px is not.
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto('/analytics');
  await expect(spending.getByTestId('ring-list')).toBeVisible();
  expect(await ringListPlacement(spending)).toBe('beside');

  await page.setViewportSize({ width: 390, height: 900 });
  await expect(async () => {
    expect(await ringListPlacement(spending)).toBe('below');
  }).toPass();
});

test("Analytics' Card sections wait and fail in Card frames; its other sections stay plain tiles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const section = (name: string) => page.getByRole('region', { name, exact: true });

  await whileCardQueriesWait(async (cancelWaiting) => {
    await page.goto('/analytics', { waitUntil: 'commit' });
    const waiting = section('Profit per interval').and(page.locator('[aria-busy="true"]'));
    await expect(waiting).toBeVisible();
    expect(await containerType(waiting)).toBe('inline-size');
    expect(await containerType(section('Key figures'))).toBe('normal');

    await expect(async () => {
      await cancelWaiting();
      await expect(failedCard(page, 'Profit per interval')).toBeVisible({ timeout: 500 });
    }).toPass();
    expect(await containerType(failedCard(page, 'Profit per interval'))).toBe('inline-size');
  });
});
