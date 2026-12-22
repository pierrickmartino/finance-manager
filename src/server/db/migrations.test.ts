import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createDatabase, databaseUrl, dropDatabase } from '@test/support/postgres';
import { migrate } from './migrate';

describe('migrations', () => {
  const name = `${inject('testDatabase').prefix}_migrations`;
  const url = databaseUrl(name);

  beforeAll(() => createDatabase(name));
  afterAll(() => dropDatabase(name));

  it('all apply, roll back, and apply again on an empty database', async () => {
    const applied = await migrate(url, { quiet: true });
    expect(applied.length).toBeGreaterThan(0);

    const rolledBack = await migrate(url, { direction: 'down', count: Infinity, quiet: true });
    expect(rolledBack).toEqual([...applied].reverse());

    expect(await migrate(url, { quiet: true })).toEqual(applied);
    expect(await migrate(url, { quiet: true })).toEqual([]);
  });
});

describe('making a Tranche a part of its loan Account (ADR-0043)', () => {
  const name = `${inject('testDatabase').prefix}_tranche_parts`;
  const url = databaseUrl(name);
  const MIGRATION = '20261214172802_tranche_part_of_loan_account';

  beforeAll(() => createDatabase(name));
  afterAll(() => dropDatabase(name));

  async function withClient<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    try {
      return await run(client);
    } finally {
      await client.end();
    }
  }

  it('keeps each existing Tranche, borrowing what its Account opened at, and its links', async () => {
    await migrate(url, { quiet: true });
    // Rolls back every later migration too, so the test holds as new ones are added.
    for (;;) {
      const [rolledBack] = await migrate(url, { direction: 'down', quiet: true });
      if (!rolledBack || rolledBack === MIGRATION) break;
    }
    const accountId = await withClient(async (client) => {
      const bank = await client.query<{ id: string }>(
        `INSERT INTO bank (name) VALUES ('UBS') RETURNING id`,
      );
      const account = await client.query<{ id: string }>(
        `INSERT INTO account (bank_id, name, kind, currency, opening_balance_minor, opening_date)
         VALUES ($1, 'Fixed 10y', 'loan', 'CHF', -50000000, '2024-01-01') RETURNING id`,
        [bank.rows[0]!.id],
      );
      const id = account.rows[0]!.id;
      const mortgage = await client.query<{ id: string }>(
        `INSERT INTO mortgage (name) VALUES ('Home') RETURNING id`,
      );
      await client.query(
        `INSERT INTO tranche (account_id, mortgage_id, rate_type, rate_basis_points, start_date,
                              maturity_date)
         VALUES ($1, $2, 'fixed', 125, '2024-01-01', '2034-01-01')`,
        [id, mortgage.rows[0]!.id],
      );
      await client.query(
        `INSERT INTO "transaction" (account_id, is_manual, booking_date, amount_minor, currency,
                                    raw_description, tranche_id)
         VALUES ($1, true, '2024-03-31', -62500, 'CHF', 'Interest', $1)`,
        [id],
      );
      return id;
    });

    expect((await migrate(url, { quiet: true }))[0]).toBe(MIGRATION);

    await withClient(async (client) => {
      const tranches = await client.query(
        `SELECT id, account_id AS "accountId", amount_borrowed_minor AS "amountBorrowedMinor",
                replaces_tranche_id AS "replacesTrancheId"
           FROM tranche`,
      );
      expect(tranches.rows).toEqual([
        {
          id: expect.any(String),
          accountId,
          amountBorrowedMinor: '50000000',
          replacesTrancheId: null,
        },
      ]);
      const links = await client.query(`SELECT tranche_id AS "trancheId" FROM "transaction"`);
      expect(links.rows).toEqual([{ trancheId: tranches.rows[0].id }]);
    });
  });
});

describe('linking each Mortgage to its Real Estate (ADR-0045)', () => {
  const name = `${inject('testDatabase').prefix}_mortgage_real_estate`;
  const url = databaseUrl(name);
  const MIGRATION = '20261215230000_link_mortgage_to_real_estate';

  beforeAll(() => createDatabase(name));
  afterAll(() => dropDatabase(name));

  async function withClient<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    try {
      return await run(client);
    } finally {
      await client.end();
    }
  }

  it('keeps each existing Mortgage, naming no Real Estate, and keeps a named one from deletion', async () => {
    await migrate(url, { quiet: true });
    // Rolls back every later migration too, so the test holds as new ones are added.
    for (;;) {
      const [rolledBack] = await migrate(url, { direction: 'down', quiet: true });
      if (!rolledBack || rolledBack === MIGRATION) break;
    }
    await withClient((client) => client.query(`INSERT INTO mortgage (name) VALUES ('Home')`));

    await migrate(url, { quiet: true });

    await withClient(async (client) => {
      const mortgages = await client.query(
        `SELECT name, real_estate_id AS "realEstateId" FROM mortgage`,
      );
      expect(mortgages.rows).toEqual([{ name: 'Home', realEstateId: null }]);
      const house = await client.query<{ id: string }>(
        `INSERT INTO real_estate (name) VALUES ('House') RETURNING id`,
      );
      await client.query(`UPDATE mortgage SET real_estate_id = $1`, [house.rows[0]!.id]);
      await expect(client.query(`DELETE FROM real_estate`)).rejects.toMatchObject({
        code: '23503',
      });
    });
  });
});

describe('naming the Holder of a 3a Account (ADR-0048)', () => {
  const name = `${inject('testDatabase').prefix}_account_holder`;
  const url = databaseUrl(name);
  const MIGRATION = '20261221214401_create_holder';

  beforeAll(() => createDatabase(name));
  afterAll(() => dropDatabase(name));

  async function withClient<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    try {
      return await run(client);
    } finally {
      await client.end();
    }
  }

  it('keeps each existing Account, without a Holder, and lets only a 3a one name a Holder', async () => {
    await migrate(url, { quiet: true });
    // Rolls back every later migration too, so the test holds as new ones are added.
    for (;;) {
      const [rolledBack] = await migrate(url, { direction: 'down', quiet: true });
      if (!rolledBack || rolledBack === MIGRATION) break;
    }
    await withClient(async (client) => {
      const bank = await client.query<{ id: string }>(
        `INSERT INTO bank (name) VALUES ('VIAC') RETURNING id`,
      );
      await client.query(
        `INSERT INTO account (bank_id, name, kind, currency, opening_balance_minor)
         VALUES ($1, 'Pillar', '3a', 'CHF', 100), ($1, 'Savings', 'savings', 'CHF', 200)`,
        [bank.rows[0]!.id],
      );
    });

    await migrate(url, { quiet: true });

    await withClient(async (client) => {
      const accounts = await client.query(
        `SELECT name, holder_id AS "holderId" FROM account ORDER BY name`,
      );
      expect(accounts.rows).toEqual([
        { name: 'Pillar', holderId: null },
        { name: 'Savings', holderId: null },
      ]);
      const holder = await client.query<{ id: string }>(
        `INSERT INTO holder (name) VALUES ('Anna') RETURNING id`,
      );
      const setHolder = `UPDATE account SET holder_id = $1 WHERE kind = $2`;
      await client.query(setHolder, [holder.rows[0]!.id, '3a']);
      await expect(client.query(setHolder, [holder.rows[0]!.id, 'savings'])).rejects.toMatchObject({
        constraint: 'account_holder_only_3a',
      });
      await expect(client.query(`DELETE FROM holder`)).rejects.toMatchObject({ code: '23503' });
    });
  });
});

describe('storing the Import format that read a previewed file', () => {
  const name = `${inject('testDatabase').prefix}_preview_format`;
  const url = databaseUrl(name);
  const MIGRATION = '20261222180000_store_import_preview_format';
  let client: pg.Client;

  beforeAll(async () => {
    await createDatabase(name);
    await migrate(url, { quiet: true });
    // Rolls back every later migration too, so the test holds as new ones are added.
    for (;;) {
      const [rolledBack] = await migrate(url, { direction: 'down', quiet: true });
      if (!rolledBack || rolledBack === MIGRATION) break;
    }
    client = new pg.Client({ connectionString: url });
    await client.connect();
  });
  afterAll(async () => {
    await client?.end();
    await dropDatabase(name);
  });

  it("gives each existing preview its Account's format, and drops those of an Account without one", async () => {
    await client.query(`
      WITH b AS (INSERT INTO bank (name) VALUES ('UBS') RETURNING id),
        a AS (
          INSERT INTO account (bank_id, name, kind, currency, import_format)
          SELECT b.id, v.name, 'current', 'CHF', v.format
          FROM b, (VALUES ('With', 'ubs_csv'), ('Without', NULL)) AS v (name, format)
          RETURNING id, name)
      INSERT INTO import_preview (account_id, file_name, statement) SELECT id, name, '{}' FROM a`);

    await migrate(url, { quiet: true });

    const previews = await client.query(
      `SELECT file_name AS "fileName", import_format AS "importFormat" FROM import_preview`,
    );
    expect(previews.rows).toEqual([{ fileName: 'With', importFormat: 'ubs_csv' }]);
  });
});
