import { z } from 'zod';
import type { ActorType, ServiceContext } from '../context';
import { parseInput, ValidationError } from '../errors';
import type { HistoryEntityType, JsonValue } from './recorder';

export { HISTORY_ENTITY_TYPES } from './recorder';
export type {
  EntityChange,
  HistoryEntityType,
  HistoryRecorder,
  HistorySnapshot,
  JsonValue,
} from './recorder';

export interface HistoryEntry {
  id: string;
  batchId: string;
  at: Date;
  actorType: ActorType;
  actorId: string | null;
  entityType: HistoryEntityType;
  entityId: string;
  field: string;
  before: JsonValue;
  after: JsonValue;
}

export const ACTOR_TYPES = ['manual', 'rule', 'import', 'system'] as const satisfies ActorType[];

const DEFAULT_HISTORY_LIMIT = 500;
const MAX_HISTORY_LIMIT = 2000;
/** How many entries a page of the History page lists. */
export const HISTORY_PAGE_SIZE = 50;
const MAX_ID_LENGTH = 100;
/** Dates in History filters are calendar days in the user's (Swiss) local time. */
const HISTORY_TIME_ZONE = 'Europe/Zurich';

/** A filter field that is absent when blank, as an empty form field submits it. */
function optional<S extends z.ZodType>(schema: S) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema.optional());
}

const historyFilterInput = z.object({
  from: optional(z.iso.date({ error: 'From must be a date (YYYY-MM-DD)' })),
  to: optional(z.iso.date({ error: 'To must be a date (YYYY-MM-DD)' })),
  entityType: optional(z.string().trim().max(MAX_ID_LENGTH)),
  entityId: optional(z.string().trim().max(MAX_ID_LENGTH)),
  actorType: optional(z.enum(ACTOR_TYPES, { error: 'Unknown actor' })),
  actorId: optional(z.string().trim().max(MAX_ID_LENGTH)),
  batchId: optional(z.uuid({ error: 'Batch must be a Batch id' })),
  limit: z.number().int().min(1).max(MAX_HISTORY_LIMIT).default(DEFAULT_HISTORY_LIMIT),
});

/** Every field is optional; blank strings mean "no filter". */
export type HistoryFilter = z.input<typeof historyFilterInput>;

/** The WHERE clause of a filter, and its parameters. */
function whereOf(input: z.output<typeof historyFilterInput>): { sql: string; params: unknown[] } {
  if (input.from && input.to && input.from > input.to) {
    throw new ValidationError('From must not be after To');
  }
  const localDay = `(at AT TIME ZONE '${HISTORY_TIME_ZONE}')::date`;
  const conditions = (
    [
      [`${localDay} >=`, input.from, 'date'],
      [`${localDay} <=`, input.to, 'date'],
      ['entity_type =', input.entityType, 'text'],
      ['entity_id =', input.entityId, 'text'],
      ['actor_type =', input.actorType, 'text'],
      ['actor_id =', input.actorId, 'text'],
      ['batch_id =', input.batchId, 'uuid'],
    ] as const
  ).filter(([, value]) => value !== undefined);
  return {
    sql: conditions.length
      ? `WHERE ${conditions.map(([test, , type], n) => `${test} $${n + 1}::${type}`).join(' AND ')}`
      : '',
    params: conditions.map(([, value]) => value),
  };
}

const SELECT_ENTRY = `
  SELECT id, batch_id AS "batchId", at, actor_type AS "actorType", actor_id AS "actorId",
         entity_type AS "entityType", entity_id AS "entityId", field, before, after
  FROM history_entry`;

/** History entries matching every given filter, newest first, at most `limit` of them. */
export async function listHistory(
  ctx: ServiceContext,
  filter: HistoryFilter = {},
): Promise<HistoryEntry[]> {
  const input = parseInput(historyFilterInput, filter);
  const { sql, params } = whereOf(input);
  const result = await ctx.db.query<HistoryEntry>(
    `${SELECT_ENTRY} ${sql} ORDER BY seq DESC LIMIT $${params.length + 1}`,
    [...params, input.limit],
  );
  return result.rows;
}

/**
 * Recorded for the app alone, and told to no one: the key an Import spots duplicates by, and a
 * Tranche's own id.
 */
const IS_TOLD = "field NOT IN ('fingerprint', 'id')";

/** One page of the entries matching a filter, newest first. */
export interface HistoryPage {
  entries: HistoryEntry[];
  /** How many match, on every page. */
  total: number;
  /** From 1. A page past the end reads as the last one. */
  page: number;
  pageCount: number;
}

/** The page `page` (from 1) of the entries matching the filter, `HISTORY_PAGE_SIZE` a page. */
export async function listHistoryPage(
  ctx: ServiceContext,
  filter: HistoryFilter,
  page: number,
): Promise<HistoryPage> {
  const { sql: filtered, params } = whereOf(parseInput(historyFilterInput, filter));
  const sql = filtered ? `${filtered} AND ${IS_TOLD}` : `WHERE ${IS_TOLD}`;
  const counted = await ctx.db.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM history_entry ${sql}`,
    params,
  );
  const { total } = counted.rows[0]!;
  const pageCount = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
  const shown = Math.min(Math.max(1, page), pageCount);
  const { rows } = await ctx.db.query<HistoryEntry>(
    `${SELECT_ENTRY} ${sql} ORDER BY seq DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, HISTORY_PAGE_SIZE, (shown - 1) * HISTORY_PAGE_SIZE],
  );
  return { entries: rows, total, page: shown, pageCount };
}

/** What a Batch did: how many entries it wrote, as the History page lists them, and its readable summary when it has one. */
export interface BatchDescription {
  count: number;
  summary: string | null;
}

/** Describes each given Batch, by its id. */
export async function describeBatches(
  ctx: ServiceContext,
  batchIds: readonly string[],
): Promise<Record<string, BatchDescription>> {
  const [summaries, counts] = await Promise.all([
    getBatchSummaries(ctx, batchIds),
    ctx.db.query<{ id: string; count: number }>(
      `SELECT batch_id AS id, count(*)::int AS count FROM history_entry
       WHERE batch_id = ANY($1::uuid[]) AND ${IS_TOLD} GROUP BY batch_id`,
      [batchIds],
    ),
  ]);
  return Object.fromEntries(
    counts.rows.map(({ id, count }) => [id, { count, summary: summaries[id] ?? null }]),
  );
}

/** The readable summary of each given Batch that has one, keyed by Batch id. */
export async function getBatchSummaries(
  ctx: ServiceContext,
  batchIds: readonly string[],
): Promise<Record<string, string>> {
  const ids = parseInput(z.array(z.uuid({ error: 'Batch must be a Batch id' })), batchIds);
  if (ids.length === 0) return {};
  const result = await ctx.db.query<{ id: string; summary: string }>(
    `SELECT id, summary FROM history_batch WHERE id = ANY($1::uuid[])`,
    [ids],
  );
  return Object.fromEntries(result.rows.map((row) => [row.id, row.summary]));
}
