import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { capitalized } from '@/lib/text';
import { mutate, type MutationScope, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';
import type { HistoryEntityType, HistorySnapshot } from '../history';

/**
 * What an item is worth on a date, entered by hand, in CHF minor units: a Real Estate's Valuations
 * and the values of what stands beside the Accounts. The rules are the same for each: zero or
 * more, at most one per item and date, and the latest on or before a date holds until the next.
 */
export type DatedValue<AssetField extends string> = Record<AssetField, string> & {
  id: string;
  date: string;
  amountMinor: number;
};

/** A value with its change since the one before it; null on the first. */
export type DatedValueChange<V> = V & { changeMinor: number | null };

export interface DatedValueInput {
  date: string;
  amountMinor: number;
}

export interface OnDateInput {
  date: string;
}

const isoDate = z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' });

/** The date a value is read on. */
export const onDateInput = z.object({ date: isoDate });

interface DatedValueKind<AssetField extends string> {
  /** One value in user messages, inside a sentence: "Valuation", "value". */
  noun: string;
  entityType: HistoryEntityType;
  /**
   * The table of values, with `id`, `date` and `amount_minor`, and its unique constraint on the
   * asset and date. Names from the code, never from input: they are written into the SQL.
   */
  table: string;
  uniqueConstraint: string;
  /** What the values are of. */
  asset: {
    /** In user messages: "Real Estate". */
    name: string;
    table: string;
    /** The values' column naming it, and the field that column is read as. */
    column: string;
    field: AssetField;
  };
}

/** An asset with its value on several dates. */
export interface AssetValues {
  id: string;
  name: string;
  /** One per date asked, in CHF minor units; null before its first value. */
  values: (number | null)[];
}

/** One kind of dated value: writes with their History, and reads. */
export interface DatedValues<V> {
  record(ctx: ServiceContext, assetId: string, input: DatedValueInput): Promise<V>;
  update(ctx: ServiceContext, id: string, input: DatedValueInput): Promise<V>;
  remove(ctx: ServiceContext, id: string): Promise<void>;
  /** Deletes every value of one asset, as part of deleting the asset itself. */
  removeAllOf(scope: MutationScope, assetId: string): Promise<void>;
  /** Every value of one asset, newest first, each with its change since the one before. */
  listChanges(db: Queryable, assetId: string): Promise<DatedValueChange<V>[]>;
  /**
   * A subquery of `columns` of the latest value on or before the SQL date expression `date`, of
   * the asset whose id is the SQL expression `assetId`; no row before its first. The one place a
   * value on a date is read.
   */
  latestOn(assetId: string, date: string, columns?: string): string;
  /**
   * The value of every asset together on each of `dates`, in CHF minor units, in the order asked:
   * each one's latest value on or before the date, zero before its first. What this kind adds to
   * Net worth on each date (ADR-0045, ADR-0048).
   */
  totalsOn(db: Queryable, dates: readonly string[]): Promise<number[]>;
  /**
   * Every asset, by name, with its value on each of `dates` in the order asked: its latest value
   * on or before the date in CHF minor units, null before its first.
   */
  valuesOn(db: Queryable, dates: readonly string[]): Promise<AssetValues[]>;
  /**
   * The ids of every asset with a value above zero at some time from `from` to `to`, both
   * included: above zero on `from`, or by a value dated after it up to `to`. Sorted.
   */
  valuedBetween(db: Queryable, from: string, to: string): Promise<string[]>;
}

/** Each value with its change since the one before, oldest first in, newest first out. */
function withChanges<V extends { amountMinor: number }>(
  oldestFirst: readonly V[],
): DatedValueChange<V>[] {
  return oldestFirst
    .map((value, index) => {
      const previous = oldestFirst[index - 1];
      const changeMinor = previous ? value.amountMinor - previous.amountMinor : null;
      return { ...value, changeMinor };
    })
    .reverse();
}

const uuid = z.uuid();

export function datedValues<AssetField extends string>(
  kind: DatedValueKind<AssetField>,
): DatedValues<DatedValue<AssetField>> {
  type Value = DatedValue<AssetField>;
  const { noun, table, asset } = kind;
  const label = capitalized(noun);
  const columns = `id, ${asset.column} AS "${asset.field}", date, amount_minor AS "amountMinor"`;

  const valueInput = z.object({
    date: isoDate,
    amountMinor: z
      .number({ error: `${label} is required` })
      .int(`${label} must be in minor units`)
      .min(0, `A ${noun} cannot be negative`)
      .refine((value) => Number.isSafeInteger(value), `${label} is too large`),
  });

  function snapshot(value: Value): HistorySnapshot {
    return { [asset.field]: value[asset.field], date: value.date, amountMinor: value.amountMinor };
  }

  /** Checks the asset exists, keeping it from being deleted until the transaction ends. */
  async function requireAsset(db: Queryable, id: string): Promise<void> {
    const found =
      uuid.safeParse(id).success &&
      (await db.query(`SELECT 1 FROM ${asset.table} WHERE id = $1 FOR KEY SHARE`, [id])).rows[0];
    if (!found) throw new NotFoundError(`${asset.name} not found`);
  }

  async function findLocked(db: Queryable, id: string): Promise<Value> {
    const found =
      uuid.safeParse(id).success &&
      (await db.query<Value>(`SELECT ${columns} FROM ${table} WHERE id = $1 FOR UPDATE`, [id]))
        .rows[0];
    if (!found) throw new NotFoundError(`${label} not found`);
    return found;
  }

  /** Runs a write that may put a second value on a date, mapping that to a user message. */
  async function withOnePerDate<T>(date: string, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error: unknown) {
      if (isUniqueViolation(error, kind.uniqueConstraint)) {
        throw new ConflictError(`This ${asset.name} already has a ${noun} on ${date}`);
      }
      throw error;
    }
  }

  function latestOn(assetId: string, date: string, selected = 'amount_minor'): string {
    return `(
        SELECT ${selected} FROM ${table}
        WHERE ${asset.column} = ${assetId} AND date <= ${date}
        ORDER BY date DESC
        LIMIT 1
      )`;
  }

  return {
    async record(ctx, assetId, input) {
      const values = parseInput(valueInput, input);
      return mutate(ctx, async ({ tx, history }) => {
        await requireAsset(tx, assetId);
        const result = await withOnePerDate(values.date, () =>
          tx.query<Value>(
            `INSERT INTO ${table} (${asset.column}, date, amount_minor) VALUES ($1, $2, $3)
             RETURNING ${columns}`,
            [assetId, values.date, values.amountMinor],
          ),
        );
        const created = result.rows[0]!;
        await history.record(kind.entityType, created.id, null, snapshot(created));
        return created;
      });
    },

    async update(ctx, id, input) {
      const values = parseInput(valueInput, input);
      return mutate(ctx, async ({ tx, history }) => {
        const before = await findLocked(tx, id);
        const result = await withOnePerDate(values.date, () =>
          tx.query<Value>(
            `UPDATE ${table} SET date = $1, amount_minor = $2 WHERE id = $3 RETURNING ${columns}`,
            [values.date, values.amountMinor, id],
          ),
        );
        const after = result.rows[0]!;
        await history.record(kind.entityType, id, snapshot(before), snapshot(after));
        return after;
      });
    },

    async remove(ctx, id) {
      await mutate(ctx, async ({ tx, history }) => {
        const before = await findLocked(tx, id);
        await tx.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
        await history.record(kind.entityType, id, snapshot(before), null);
      });
    },

    async removeAllOf({ tx, history }, assetId) {
      const deleted = await tx.query<Value>(
        `DELETE FROM ${table} WHERE ${asset.column} = $1 RETURNING ${columns}`,
        [assetId],
      );
      await history.recordMany(
        kind.entityType,
        deleted.rows.map((value) => ({
          entityId: value.id,
          before: snapshot(value),
          after: null,
        })),
      );
    },

    async listChanges(db, assetId) {
      const result = await db.query<Value>(
        `SELECT ${columns} FROM ${table} WHERE ${asset.column} = $1 ORDER BY date`,
        [assetId],
      );
      return withChanges(result.rows);
    },

    latestOn,

    async totalsOn(db, dates) {
      if (dates.length === 0) return [];
      const result = await db.query<{ n: number; totalMinor: number }>(
        `SELECT d.n::int AS n, coalesce(sum(v.amount_minor), 0)::bigint AS "totalMinor"
         FROM unnest($1::date[]) WITH ORDINALITY AS d(date, n)
         CROSS JOIN ${asset.table} a
         CROSS JOIN LATERAL (SELECT ${latestOn('a.id', 'd.date')} AS amount_minor) v
         GROUP BY d.n`,
        [dates],
      );
      const byIndex = new Map(result.rows.map((row) => [row.n - 1, row.totalMinor]));
      return dates.map((_, index) => byIndex.get(index) ?? 0);
    },

    async valuesOn(db, dates) {
      const result = await db.query<AssetValues>(
        `SELECT a.id, a.name,
                ARRAY(
                  SELECT ${latestOn('a.id', 'd.date')}::float8
                  FROM unnest($1::date[]) WITH ORDINALITY AS d(date, n) ORDER BY d.n
                ) AS values
         FROM ${asset.table} a ORDER BY lower(a.name), a.name, a.id`,
        [dates],
      );
      return result.rows;
    },

    async valuedBetween(db, from, to) {
      const result = await db.query<{ id: string }>(
        `SELECT a.id FROM ${asset.table} a
         WHERE ${latestOn('a.id', '$1')} > 0
         OR EXISTS (
           SELECT 1 FROM ${table}
           WHERE ${asset.column} = a.id AND date > $1 AND date <= $2 AND amount_minor > 0
         )
         ORDER BY a.id`,
        [from, to],
      );
      return result.rows.map((row) => row.id);
    },
  };
}
