import { z } from 'zod';
import { PENSION_ASSET_TYPES, type PensionAssetType } from '@/lib/pension/types';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { onDateInput, type DatedValueChange, type OnDateInput } from '../dated-values';
import { NotFoundError, parseInput } from '../errors';
import type { HistorySnapshot } from '../history';
import { findHolder } from './holders';
import { PENSION_ASSET_VALUES, type PensionAssetValue } from './pension-asset-values';

/**
 * A pension fund or vested benefits balance of one Holder (ADR-0047). Valued by hand in CHF, before
 * tax; it never counts in Net worth.
 */
export interface PensionAsset {
  id: string;
  name: string;
  holderId: string;
  type: PensionAssetType;
}

/** A Pension asset with its value on a date. */
export interface ValuedPensionAsset extends PensionAsset {
  holderName: string;
  /** The latest value on or before the date, in CHF minor units; zero before the first. */
  valueMinor: number;
  /** When that value was dated; null before the first. */
  valueDate: string | null;
  /** The latest value on or before the date is zero: the Pension asset was closed. */
  isClosed: boolean;
}

/** A Pension asset read on a date, with every value, newest first. */
export interface PensionAssetDetail extends ValuedPensionAsset {
  values: DatedValueChange<PensionAssetValue>[];
}

export interface PensionAssetInput {
  name: string;
  holderId: string;
  type: string;
}

const MAX_NAME_LENGTH = 100;
const PENSION_ASSET_NOT_FOUND = 'Pension asset not found';
const pensionAssetId = z.uuid();
const COLUMNS = `id, name, holder_id AS "holderId", type`;

const pensionAssetInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Pension asset name is required')
    .max(MAX_NAME_LENGTH, `Pension asset name must be at most ${MAX_NAME_LENGTH} characters`),
  holderId: z.string({ error: 'Holder is required' }).min(1, 'Holder is required'),
  type: z.enum(PENSION_ASSET_TYPES, { error: 'Type must be pension fund or vested benefits' }),
});

function snapshot({ name, holderId, type }: PensionAsset): HistorySnapshot {
  return { name, holderId, type };
}

export async function createPensionAsset(
  ctx: ServiceContext,
  input: PensionAssetInput,
): Promise<PensionAsset> {
  const { name, holderId, type } = parseInput(pensionAssetInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    await findHolder(tx, holderId, true);
    const result = await tx.query<PensionAsset>(
      `INSERT INTO pension_asset (name, holder_id, type) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
      [name, holderId, type],
    );
    const created = result.rows[0]!;
    await history.record('pension_asset', created.id, null, snapshot(created));
    return created;
  });
}

/** Reads a Pension asset, keeping it from being changed until the transaction ends. */
async function findLocked(db: Queryable, id: string): Promise<PensionAsset> {
  if (!pensionAssetId.safeParse(id).success) throw new NotFoundError(PENSION_ASSET_NOT_FOUND);
  const result = await db.query<PensionAsset>(
    `SELECT ${COLUMNS} FROM pension_asset WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(PENSION_ASSET_NOT_FOUND);
  return found;
}

export async function updatePensionAsset(
  ctx: ServiceContext,
  id: string,
  input: PensionAssetInput,
): Promise<PensionAsset> {
  const { name, holderId, type } = parseInput(pensionAssetInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    const before = await findLocked(tx, id);
    await findHolder(tx, holderId, true);
    const result = await tx.query<PensionAsset>(
      `UPDATE pension_asset SET name = $1, holder_id = $2, type = $3, updated_at = now()
       WHERE id = $4 RETURNING ${COLUMNS}`,
      [name, holderId, type, id],
    );
    const after = result.rows[0]!;
    await history.record('pension_asset', id, snapshot(before), snapshot(after));
    return after;
  });
}

/** Deletes a Pension asset with its values. */
export async function deletePensionAsset(ctx: ServiceContext, id: string): Promise<void> {
  await mutate(ctx, async (scope) => {
    const { tx, history } = scope;
    const before = await findLocked(tx, id);
    await PENSION_ASSET_VALUES.removeAllOf(scope, id);
    await tx.query('DELETE FROM pension_asset WHERE id = $1', [id]);
    await history.record('pension_asset', id, snapshot(before), null);
  });
}

// Each Pension asset with its value on $1: zero and no date before its first, closed at a zero one.
const SELECT_VALUED = `
  SELECT p.id, p.name, p.holder_id AS "holderId", p.type, h.name AS "holderName",
         COALESCE(v.amount_minor, 0)::bigint AS "valueMinor",
         v.date AS "valueDate",
         COALESCE(v.amount_minor = 0, false) AS "isClosed"
  FROM pension_asset p
  JOIN holder h ON h.id = p.holder_id
  LEFT JOIN LATERAL ${PENSION_ASSET_VALUES.latestOn('p.id', '$1', 'date, amount_minor')} v ON true`;

/** Every Pension asset, by name, with its value on the date. */
export async function listPensionAssets(
  ctx: ServiceContext,
  input: OnDateInput,
): Promise<ValuedPensionAsset[]> {
  const { date } = parseInput(onDateInput, input);
  const result = await ctx.db.query<ValuedPensionAsset>(
    `${SELECT_VALUED} ORDER BY lower(p.name), p.name, p.id`,
    [date],
  );
  return result.rows;
}

/** What every Pension asset is worth on the date together, in CHF minor units; zero with none. */
export async function totalPensionAssets(ctx: ServiceContext, input: OnDateInput): Promise<number> {
  const assets = await listPensionAssets(ctx, input);
  return assets.reduce((sum, { valueMinor }) => sum + valueMinor, 0);
}

/** A Pension asset with its value on the date and every value it was given. */
export async function getPensionAsset(
  ctx: ServiceContext,
  id: string,
  input: OnDateInput,
): Promise<PensionAssetDetail> {
  const { date } = parseInput(onDateInput, input);
  if (!pensionAssetId.safeParse(id).success) throw new NotFoundError(PENSION_ASSET_NOT_FOUND);
  const result = await ctx.db.query<ValuedPensionAsset>(`${SELECT_VALUED} WHERE p.id = $2`, [
    date,
    id,
  ]);
  const found = result.rows[0];
  if (!found) throw new NotFoundError(PENSION_ASSET_NOT_FOUND);
  return { ...found, values: await PENSION_ASSET_VALUES.listChanges(ctx.db, id) };
}
