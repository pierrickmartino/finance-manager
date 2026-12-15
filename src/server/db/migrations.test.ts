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
