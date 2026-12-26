import 'server-only';
import type { Metadata } from 'next';
import { cache } from 'react';
import { NotFoundError } from '@/server/services/errors';

/** What every page's browser title ends with. */
const APP_NAME = 'Finance Manager';

/** A page's browser title, by the page's own name. */
export const titled = (name: string): Metadata => ({ title: `${name} · ${APP_NAME}` });

/**
 * The browser title of an item's page, named as its heading is (docs/design-system.md, The page
 * header), so several open side by side can be told apart. An item that is gone reads "Not found".
 */
export async function namedMetadata(readName: () => Promise<string>): Promise<Metadata> {
  try {
    return titled(await readName());
  } catch (error: unknown) {
    if (error instanceof NotFoundError) return titled('Not found');
    throw error;
  }
}

/**
 * `read`, run once per request for equal arguments, so a page and its title share one reading.
 * React's `cache` tells objects apart by identity; this compares them by their JSON.
 */
export function readOnce<Args extends readonly unknown[], Result>(
  read: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  const byKey = cache((key: string) => read(...(JSON.parse(key) as Args)));
  return (...args) => byKey(JSON.stringify(args));
}
