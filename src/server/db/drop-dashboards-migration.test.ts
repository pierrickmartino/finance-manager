import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createDatabase, databaseUrl, dropDatabase } from '@test/support/postgres';
import { migrate } from './migrate';

/** The migration that removes Dashboards and Widgets (ADR-0023). */
const DROP_MIGRATION = '20261129195500_drop_dashboards_and_widgets';

const WIDGET_BATCH = '00000000-0000-4000-8000-000000000001';
const MIXED_BATCH = '00000000-0000-4000-8000-000000000002';
/** A summary with no entries at all, which has nothing to do with Widgets. */
const LONE_BATCH = '00000000-0000-4000-8000-000000000003';

describe('the migration that removes Dashboards and Widgets', () => {
  const name = `${inject('testDatabase').prefix}_drop_dashboards`;
  const url = databaseUrl(name);
  let db: pg.Client;

  async function tableExists(table: string): Promise<boolean> {
    const result = await db.query<{ exists: boolean }>(
      'SELECT to_regclass($1) IS NOT NULL AS exists',
      [table],
    );
    return result.rows[0]!.exists;
  }

  async function entityTypes(): Promise<string[]> {
    const result = await db.query<{ entity_type: string }>(
      'SELECT DISTINCT entity_type FROM history_entry ORDER BY entity_type',
    );
    return result.rows.map((row) => row.entity_type);
  }

  async function summaries(): Promise<string[]> {
    const result = await db.query<{ id: string }>('SELECT id FROM history_batch ORDER BY id');
    return result.rows.map((row) => row.id);
  }

  beforeAll(async () => {
    await createDatabase(name);
    await migrate(url, { quiet: true });
    for (;;) {
      const [rolledBack] = await migrate(url, { direction: 'down', quiet: true });
      if (!rolledBack || rolledBack === DROP_MIGRATION) break;
    }
    db = new pg.Client({ connectionString: url });
    await db.connect();

    const dashboard = await db.query<{ id: string }>(
      `INSERT INTO dashboard (name) VALUES ('Overview') RETURNING id`,
    );
    await db.query(`INSERT INTO widget (name, query, dashboard_id) VALUES ('Spending', '{}', $1)`, [
      dashboard.rows[0]!.id,
    ]);
    const entry = `INSERT INTO history_entry (batch_id, actor_type, entity_type, entity_id, field, after)
      VALUES ($1, 'manual', $2, 'x', 'name', '"x"')`;
    await db.query(entry, [WIDGET_BATCH, 'widget']);
    await db.query(entry, [WIDGET_BATCH, 'dashboard']);
    await db.query(entry, [MIXED_BATCH, 'widget']);
    await db.query(entry, [MIXED_BATCH, 'account']);
    await db.query(
      `INSERT INTO history_batch (id, summary) VALUES ($1, 'Added a Widget'), ($2, 'Mixed'), ($3, 'Lone')`,
      [WIDGET_BATCH, MIXED_BATCH, LONE_BATCH],
    );

    await migrate(url, { quiet: true });
  });

  afterAll(async () => {
    await db?.end();
    await dropDatabase(name);
  });

  it('drops the widget and dashboard tables', async () => {
    expect(await tableExists('widget')).toBe(false);
    expect(await tableExists('dashboard')).toBe(false);
  });

  it('deletes the History of Widgets and Dashboards and keeps everything else', async () => {
    expect(await entityTypes()).toEqual(['account']);
  });

  it('deletes the summary of a Batch it leaves empty, and keeps every other', async () => {
    expect(await summaries()).toEqual([MIXED_BATCH, LONE_BATCH]);
  });

  it('keeps History append-only afterwards', async () => {
    await expect(db.query('DELETE FROM history_entry')).rejects.toThrow(/append-only/);
  });
});
