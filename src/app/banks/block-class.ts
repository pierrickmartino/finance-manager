import type { SkylineBlock } from './skyline';

/** What is held, from the largest Account's step down; the fourth and smaller share the last. */
const HELD_CLASSES = ['bg-ramp-2', 'bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5'] as const;

/** An Account's block, and its swatch in the Bank's detail: a ramp step held, an outline owed. */
export function blockClass({ isOwed, rank }: Pick<SkylineBlock, 'isOwed' | 'rank'>): string {
  if (isOwed) return 'border border-dashed border-ramp-3 bg-sunken';
  return `border-t border-paper ${HELD_CLASSES[Math.min(rank, HELD_CLASSES.length - 1)]}`;
}
