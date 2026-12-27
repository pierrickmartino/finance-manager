import type { Locator, Page } from '@playwright/test';

/** A control and what a finger hits: its own box, or its larger invisible hit area. */
export interface TouchTarget {
  name: string;
  width: number;
  height: number;
  /** Among others in a table's row, where 24px is enough (ADR-0034). */
  isInRow: boolean;
  /** Typed in: it keeps a button's height, and a tap on its label reaches it too (ADR-0060). */
  isTyped: boolean;
}

/**
 * The visible controls of the open dialog, or else of the page, with the size they offer a finger
 * (`touch-target` counted). A link inside a sentence is exempt, as WCAG's target size allows, and so is
 * what a chart draws, whose size says an amount.
 */
export async function touchTargets(page: Page): Promise<TouchTarget[]> {
  return page.evaluate(() => {
    // A table's cells, and the Category rows, a list laid out as a table.
    const ROW = 'td, [role="cell"], ul[aria-label^="Categories of "] > li';
    const root = document.querySelector('[role="dialog"]') ?? document.querySelector('main')!;
    const isTick = (element: Element) =>
      element.matches('[type="checkbox"], [type="radio"], [role="checkbox"]');
    return (
      [
        ...root.querySelectorAll<HTMLElement>(
          'a[href], button, summary, select, textarea, input:not([type="hidden"]), [role="combobox"]',
        ),
      ]
        .filter((element) => element.checkVisibility({ visibilityProperty: true }))
        .filter((element) => element.getClientRects().length > 0)
        // Not a control a finger can reach: the hidden native field a shadcn control submits through.
        .filter((element) => !element.closest('[aria-hidden="true"], [inert]'))
        .filter((element) => !element.closest('figure, nav[aria-label="Category groups"]'))
        .filter((element) => {
          // The sentence is the block of text around it, whatever inline wrappers stand between.
          let block: Element | null = element;
          while (block && getComputedStyle(block).display === 'inline') block = block.parentElement;
          const words = block?.textContent?.trim() ?? '';
          return block === element || words.length === (element.textContent?.trim().length ?? 0);
        })
        .map((element) => {
          // A tick's words are part of it: a tap anywhere on its label ticks it.
          const target = (isTick(element) && element.closest('label')) || element;
          const box = target.getBoundingClientRect();
          const after = getComputedStyle(target, '::after');
          const hasArea = after.content !== 'none' && after.position === 'absolute';
          return {
            name: (
              element.getAttribute('aria-label') ||
              element.innerText ||
              element.getAttribute('name') ||
              element.id
            ).trim(),
            width: Math.round(Math.max(box.width, hasArea ? parseFloat(after.width) : 0)),
            height: Math.round(Math.max(box.height, hasArea ? parseFloat(after.height) : 0)),
            isInRow: element.closest(ROW) !== null,
            isTyped: element.matches('input, textarea') && !isTick(element),
          };
        })
    );
  });
}

const TARGET = 44;
const ROW_TARGET = 24;
const FIELD_HEIGHT = 32;

/**
 * The controls too small to touch: under 44px either way, or under 24px in a table's row. A field to
 * type in is at least as tall as a button.
 */
export async function smallTargets(page: Page): Promise<TouchTarget[]> {
  return (await touchTargets(page)).filter(({ width, height, isInRow, isTyped }) => {
    const least = isInRow ? ROW_TARGET : TARGET;
    return width < least || height < (isTyped && !isInRow ? FIELD_HEIGHT : least);
  });
}

/** What a finger hits of one control, its invisible hit area counted, in px. */
export const touchHeight = (control: Locator): Promise<number> =>
  control.evaluate((element) => {
    const after = getComputedStyle(element, '::after');
    const area = after.position === 'absolute' ? parseFloat(after.height) : 0;
    return Math.max(element.getBoundingClientRect().height, area);
  });
