/**
 * Helpers for how a Card lays out from its own width (spec #93): finding a Card in each of its
 * states, measuring its ring and lead, and holding Analytics on its placeholders (or failing its
 * queries) with a lock on the Split lines.
 */
import type { Locator, Page } from '@playwright/test';
import { createDb } from '../../src/server/db/client';
import { databaseUrl } from '../../test/support/postgres';

/** Where a ring's list sits: below the ring, or beside it. */
export type Placement = 'below' | 'beside';

/** A loaded Card, by its name. */
export function card(page: Page, name: string): Locator {
  return page
    .getByRole('region', { name, exact: true })
    .and(page.locator('[aria-labelledby^="card-"]'));
}

/** A Card still waiting on its query. */
export function cardPlaceholder(page: Page, name: string): Locator {
  return page.getByRole('region', { name, exact: true }).and(page.locator('[aria-busy="true"]'));
}

/** A Card whose query failed unexpectedly: its error boundary. */
export function failedCard(page: Page, name: string): Locator {
  return page.getByRole('region', { name, exact: true }).filter({ has: page.getByRole('alert') });
}

/** Where a Card's (or its placeholder's) ring list sits, from their measured boxes. */
export async function ringListPlacement(of: Locator): Promise<Placement> {
  const ring = await of.getByTestId('ring').boundingBox();
  const list = await of.getByTestId('ring-list').boundingBox();
  if (!ring || !list) throw new Error('No ring or list');
  if (list.y >= ring.y + ring.height) return 'below';
  if (list.x >= ring.x + ring.width) return 'beside';
  throw new Error('The list overlaps the ring');
}

/** The computed font size of a Card's lead figure. */
export async function leadFontSize(of: Locator): Promise<string> {
  return of.getByTestId('card-lead').evaluate((el) => getComputedStyle(el).fontSize);
}

/** The height of the line a Card's lead (or its placeholder's) takes, margins included. */
export async function leadLine(of: Locator): Promise<number> {
  return of.getByTestId('card-lead').evaluate((el) => {
    const style = getComputedStyle(el);
    const margins = parseFloat(style.marginTop) + parseFloat(style.marginBottom);
    return el.getBoundingClientRect().height + margins;
  });
}

/** The container type a Card sets up for what's inside it. */
export async function containerType(of: Locator): Promise<string> {
  return of.evaluate((el) => getComputedStyle(el).containerType);
}

/** The Card queries waiting on the lock: the report's one statement names `report_base`. */
const WAITING_CARD_QUERIES = `SELECT pg_cancel_backend(pid) FROM pg_stat_activity
  WHERE datname = current_database() AND pid <> pg_backend_pid()
    AND wait_event_type = 'Lock' AND query LIKE '%report_base%'`;

/**
 * A lock on the Split lines while `run` runs: every Card's query (which reads them) waits on it,
 * while the page around it (which does not) still draws.
 */
export async function whileCardQueriesWait<T>(
  run: (cancelWaiting: () => Promise<void>) => Promise<T>,
): Promise<T> {
  const db = createDb(databaseUrl(process.env.E2E_DATABASE_NAME!));
  const lock = await db.connect();
  try {
    await lock.query('BEGIN');
    await lock.query('LOCK TABLE split_line IN ACCESS EXCLUSIVE MODE');
    // Cancelling a waiting Card query makes it fail unexpectedly, as a lost database would.
    return await run(async () => {
      await db.query(WAITING_CARD_QUERIES);
    });
  } finally {
    await lock.query('ROLLBACK');
    lock.release();
    await db.end();
  }
}
