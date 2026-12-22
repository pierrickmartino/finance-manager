import { expect, type Locator } from '@playwright/test';

/**
 * Waits until React has hydrated the element. The server's HTML is visible before that, and a mouse
 * move made then is lost: nothing listens yet, and the mouse does not move again.
 */
export async function hydrated(element: Locator): Promise<void> {
  await expect
    .poll(() =>
      element.evaluate((node) => Object.keys(node).some((key) => key.startsWith('__reactProps$'))),
    )
    .toBe(true);
}
