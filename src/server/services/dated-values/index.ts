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
export type DatedValue<OwnerField extends string> = Record<OwnerField, string> & {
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

interface DatedValueKind<OwnerField extends string> {
  /** One value in user messages, inside a sentence: "Valuation", "value". */
  noun: string;
  entityType: HistoryEntityType;
  /**
   * The table of values, with `id`, `date` and `amount_minor`, and its unique constraint on the
   * owner and date. Names from the code, never from input: they are written into the SQL.
   */
  table: string;
  uniqueConstraint: string;
  /** What the values are of. */
  owner: {
    /** In user messages: "Real Estate". */
    name: string;
    table: string;
    /** The values' column naming it, and the field that column is read as. */
    column: string;
    field: OwnerField;
  };
}

/** One kind of dated value: writes with their History, and reads. */
export interface DatedValues<V> {
  record(ctx: ServiceContext, ownerId: string, input: DatedValueInput): Promise<V>;
  update(ctx: ServiceContext, id: string, input: DatedValueInput): Promise<V>;
  remove(ctx: ServiceContext, id: string): Promise<void>;
  /** Deletes every value of one owner, as part of deleting the owner itself. */
  removeAllOf(scope: MutationScope, ownerId: string): Promise<void>;
  /** Every value of one owner, newest first, each with its change since the one before. */
  listChanges(db: Queryable, ownerId: string): Promise<DatedValueChange<V>[]>;
  /**
   * A subquery of `columns` of the latest value on or before the SQL date expression `date`, of
   * the owner whose id is the SQL expression `ownerId`; no row before its first. The one place a
   * value on a date is read.
   */
  latestOn(ownerId: string, date: string, columns?: string): string;
  /**
   * The value of every owner together on each of `dates`, in CHF minor units, in the order asked:
   * each one's latest value on or before the date, zero before its first. What this kind adds to
   * Net worth on each date (ADR-0045, ADR-0048).
   */
  totalsOn(db: Queryable, dates: readonly string[]): Promise<number[]>;
  /**
   * The ids of every owner with a value above zero at some time from `from` to `to`, both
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

export function datedValues<OwnerField extends string>(
  kind: DatedValueKind<OwnerField>,
): DatedValues<DatedValue<OwnerField>> {
  type Value = DatedValue<OwnerField>;
  const { noun, table, owner } = kind;
  const label = capitalized(noun);
  const columns = `id, ${owner.column} AS "${owner.field}", date, amount_minor AS "amountMinor"`;

  const valueInput = z.object({
    date: isoDate,
    amountMinor: z
      .number({ error: `${label} is required` })
      .int(`${label} must be in minor units`)
      .min(0, `A ${noun} cannot be negative`)
      .refine((value) => Number.isSafeInteger(value), `${label} is too large`),
  });

  function snapshot(value: Value): HistorySnapshot {
    return { [owner.field]: value[owner.field], date: value.date, amountMinor: value.amountMinor };
  }

  /** Checks the owner exists, keeping it from being deleted until the transaction ends. */
  async function requireOwner(db: Queryable, id: string): Promise<void> {
    const found =
      uuid.safeParse(id).success &&
      (await db.query(`SELECT 1 FROM ${owner.table} WHERE id = $1 FOR KEY SHARE`, [id])).rows[0];
    if (!found) throw new NotFoundError(`${owner.name} not found`);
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
        throw new ConflictError(`This ${owner.name} already has a ${noun} on ${date}`);
      }
      throw error;
    }
  }

  function latestOn(ownerId: string, date: string, selected = 'amount_minor'): string {
    return `(
        SELECT ${selected} FROM ${table}
        WHERE ${owner.column} = ${ownerId} AND date <= ${date}
        ORDER BY date DESC
        LIMIT 1
      )`;
  }

  return {
    async record(ctx, ownerId, input) {
      const values = parseInput(valueInput, input);
      return mutate(ctx, async ({ tx, history }) => {
        await requireOwner(tx, ownerId);
        const result = await withOnePerDate(values.date, () =>
          tx.query<Value>(
            `INSERT INTO ${table} (${owner.column}, date, amount_minor) VALUES ($1, $2, $3)
             RETURNING ${columns}`,
            [ownerId, values.date, values.amountMinor],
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

    async removeAllOf({ tx, history }, ownerId) {
      const deleted = await tx.query<Value>(
        `DELETE FROM ${table} WHERE ${owner.column} = $1 RETURNING ${columns}`,
        [ownerId],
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

    async listChanges(db, ownerId) {
      const result = await db.query<Value>(
        `SELECT ${columns} FROM ${table} WHERE ${owner.column} = $1 ORDER BY date`,
        [ownerId],
      );
      return withChanges(result.rows);
    },

    latestOn,

    async totalsOn(db, dates) {
      if (dates.length === 0) return [];
      const result = await db.query<{ n: number; totalMinor: number }>(
        `SELECT d.n::int AS n, coalesce(sum(v.amount_minor), 0)::bigint AS "totalMinor"
         FROM unnest($1::date[]) WITH ORDINALITY AS d(date, n)
         CROSS JOIN ${owner.table} o
         CROSS JOIN LATERAL (SELECT ${latestOn('o.id', 'd.date')} AS amount_minor) v
         GROUP BY d.n`,
        [dates],
      );
      const byIndex = new Map(result.rows.map((row) => [row.n - 1, row.totalMinor]));
      return dates.map((_, index) => byIndex.get(index) ?? 0);
    },

    async valuedBetween(db, from, to) {
      const result = await db.query<{ id: string }>(
        `SELECT o.id FROM ${owner.table} o
         WHERE ${latestOn('o.id', '$1')} > 0
         OR EXISTS (
           SELECT 1 FROM ${table}
           WHERE ${owner.column} = o.id AND date > $1 AND date <= $2 AND amount_minor > 0
         )
         ORDER BY o.id`,
        [from, to],
      );
      return result.rows.map((row) => row.id);
    },
  };
}
