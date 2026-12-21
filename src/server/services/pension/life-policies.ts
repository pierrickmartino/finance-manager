import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { onDateInput, type DatedValueChange, type OnDateInput } from '../dated-values';
import { NotFoundError, parseInput } from '../errors';
import type { HistorySnapshot } from '../history';
import { findHolder } from './holders';
import { LIFE_POLICY_VALUES, type LifePolicyValue } from './life-policy-values';

/**
 * A life insurance contract of one Holder (ADR-0047), valued by hand in CHF at its surrender value,
 * never its insured sum.
 */
export interface LifePolicy {
  id: string;
  name: string;
  holderId: string;
  /** Tied to 3a it is Locked; otherwise it can be surrendered freely. */
  isTiedTo3a: boolean;
}

/** A Life policy with its surrender value on a date. */
export interface ValuedLifePolicy extends LifePolicy {
  holderName: string;
  /** The latest value on or before the date, in CHF minor units; zero before the first. */
  valueMinor: number;
  /** When that value was dated; null before the first. */
  valueDate: string | null;
  /** The latest value on or before the date is zero: the Life policy was closed. */
  isClosed: boolean;
}

/** A Life policy read on a date, with every value, newest first. */
export interface LifePolicyDetail extends ValuedLifePolicy {
  values: DatedValueChange<LifePolicyValue>[];
}

export interface LifePolicyInput {
  name: string;
  holderId: string;
  /** Null when not answered, which is refused: neither answer is assumed. */
  isTiedTo3a: boolean | null;
}

const MAX_NAME_LENGTH = 100;
const LIFE_POLICY_NOT_FOUND = 'Life policy not found';
const lifePolicyId = z.uuid();
const COLUMNS = `id, name, holder_id AS "holderId", is_tied_to_3a AS "isTiedTo3a"`;

const lifePolicyInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Life policy name is required')
    .max(MAX_NAME_LENGTH, `Life policy name must be at most ${MAX_NAME_LENGTH} characters`),
  holderId: z.string({ error: 'Holder is required' }).min(1, 'Holder is required'),
  isTiedTo3a: z.boolean({ error: 'Choose whether it is tied to 3a' }),
});

function snapshot({ name, holderId, isTiedTo3a }: LifePolicy): HistorySnapshot {
  return { name, holderId, isTiedTo3a };
}

export async function createLifePolicy(
  ctx: ServiceContext,
  input: LifePolicyInput,
): Promise<LifePolicy> {
  const { name, holderId, isTiedTo3a } = parseInput(lifePolicyInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    await findHolder(tx, holderId, true);
    const result = await tx.query<LifePolicy>(
      `INSERT INTO life_policy (name, holder_id, is_tied_to_3a) VALUES ($1, $2, $3)
       RETURNING ${COLUMNS}`,
      [name, holderId, isTiedTo3a],
    );
    const created = result.rows[0]!;
    await history.record('life_policy', created.id, null, snapshot(created));
    return created;
  });
}

/** Reads a Life policy, keeping it from being changed until the transaction ends. */
async function findLocked(db: Queryable, id: string): Promise<LifePolicy> {
  if (!lifePolicyId.safeParse(id).success) throw new NotFoundError(LIFE_POLICY_NOT_FOUND);
  const result = await db.query<LifePolicy>(
    `SELECT ${COLUMNS} FROM life_policy WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(LIFE_POLICY_NOT_FOUND);
  return found;
}

export async function updateLifePolicy(
  ctx: ServiceContext,
  id: string,
  input: LifePolicyInput,
): Promise<LifePolicy> {
  const { name, holderId, isTiedTo3a } = parseInput(lifePolicyInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    const before = await findLocked(tx, id);
    await findHolder(tx, holderId, true);
    const result = await tx.query<LifePolicy>(
      `UPDATE life_policy SET name = $1, holder_id = $2, is_tied_to_3a = $3, updated_at = now()
       WHERE id = $4 RETURNING ${COLUMNS}`,
      [name, holderId, isTiedTo3a, id],
    );
    const after = result.rows[0]!;
    await history.record('life_policy', id, snapshot(before), snapshot(after));
    return after;
  });
}

/** Deletes a Life policy with its values. */
export async function deleteLifePolicy(ctx: ServiceContext, id: string): Promise<void> {
  await mutate(ctx, async (scope) => {
    const { tx, history } = scope;
    const before = await findLocked(tx, id);
    await LIFE_POLICY_VALUES.removeAllOf(scope, id);
    await tx.query('DELETE FROM life_policy WHERE id = $1', [id]);
    await history.record('life_policy', id, snapshot(before), null);
  });
}

// Each Life policy with its value on $1: zero and no date before its first, closed at a zero one.
const SELECT_VALUED = `
  SELECT p.id, p.name, p.holder_id AS "holderId", p.is_tied_to_3a AS "isTiedTo3a",
         h.name AS "holderName",
         COALESCE(v.amount_minor, 0)::bigint AS "valueMinor",
         v.date AS "valueDate",
         COALESCE(v.amount_minor = 0, false) AS "isClosed"
  FROM life_policy p
  JOIN holder h ON h.id = p.holder_id
  LEFT JOIN LATERAL ${LIFE_POLICY_VALUES.latestOn('p.id', '$1', 'date, amount_minor')} v ON true`;

/** Every Life policy, by name, with its surrender value on the date. */
export async function listLifePolicies(
  ctx: ServiceContext,
  input: OnDateInput,
): Promise<ValuedLifePolicy[]> {
  const { date } = parseInput(onDateInput, input);
  const result = await ctx.db.query<ValuedLifePolicy>(
    `${SELECT_VALUED} ORDER BY lower(p.name), p.name, p.id`,
    [date],
  );
  return result.rows;
}

/** A Life policy with its surrender value on the date and every value it was given. */
export async function getLifePolicy(
  ctx: ServiceContext,
  id: string,
  input: OnDateInput,
): Promise<LifePolicyDetail> {
  const { date } = parseInput(onDateInput, input);
  if (!lifePolicyId.safeParse(id).success) throw new NotFoundError(LIFE_POLICY_NOT_FOUND);
  const result = await ctx.db.query<ValuedLifePolicy>(`${SELECT_VALUED} WHERE p.id = $2`, [
    date,
    id,
  ]);
  const found = result.rows[0];
  if (!found) throw new NotFoundError(LIFE_POLICY_NOT_FOUND);
  return { ...found, values: await LIFE_POLICY_VALUES.listChanges(ctx.db, id) };
}
