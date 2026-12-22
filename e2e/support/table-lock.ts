import { createDb } from '../../src/server/db/client';
import { databaseUrl } from '../../test/support/postgres';

/** The tables specs hold back, to keep what reads them loading for as long as they need. */
type LockableTable = 'fx_rate' | 'valuation';

/** Locks `table` while `run` runs: every query reading it waits until `run` is done. */
export async function whileTableLocked(
  table: LockableTable,
  run: () => Promise<void>,
): Promise<void> {
  const db = createDb(databaseUrl(process.env.E2E_DATABASE_NAME!));
  const lock = await db.connect();
  try {
    await lock.query('BEGIN');
    await lock.query(`LOCK TABLE ${table} IN ACCESS EXCLUSIVE MODE`);
    await run();
  } finally {
    await lock.query('ROLLBACK');
    lock.release();
    await db.end();
  }
}
