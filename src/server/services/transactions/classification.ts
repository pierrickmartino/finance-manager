import { z } from 'zod';
import { categoryLabel, MAX_NOTES_LENGTH } from '@/lib/classification';
import type { Queryable } from '@/server/db/client';
import type { CategoryGroupType } from '../categories';
import { findCategory } from '../categories/model';
import { mutate, type MutationScope, type ServiceContext } from '../context';
import { NotFoundError, parseInput, ValidationError } from '../errors';
import type { HistorySnapshot } from '../history';
import { findOrCreatePayee, findPayee, payeeName, type PayeeRef } from '../payees/model';
import { findOrCreateTags, findTag, tagName } from '../tags/model';
import { refuseBankFieldChanges } from './bank-fields';
import { REPORTED_PAYEE_ID } from './line-payee';
import { SELECT_TRANSACTION, transactionSnapshot, type Transaction } from './model';
import { refuseSplitCategoryChange } from './split-guard';
import {
  NAMES_OWN_TRANCHE,
  resolveTrancheId,
  SELECT_TRANCHE_REF,
  type TrancheRef,
} from './tranche-link';

/**
 * Classification of one Transaction: Payee, Category, Tags and notes (spec 63-65).
 *
 * Locking: a manual edit locks every field it was given (even to clear it), so Rules never
 * write it again; `unlockFields` hands a field back to the Rules. Locks live in
 * `transaction.locked_fields`, using the names in CLASSIFICATION_FIELDS.
 *
 * `editClassification` is the single-Transaction operation. `applyClassification` does the
 * same inside an open mutation: bulk edit (#16) calls it once per Transaction with
 * `{ by: 'manual' }`, and the Rules engine (#17) with `{ by: 'rule' }`.
 */

export const CLASSIFICATION_FIELDS = ['payee', 'category', 'tags', 'notes'] as const;
export type ClassificationField = (typeof CLASSIFICATION_FIELDS)[number];

export const CLASSIFICATION_FIELD_LABELS: Record<ClassificationField, string> = {
  payee: 'Payee',
  category: 'Category',
  tags: 'Tags',
  notes: 'Notes',
};

export type TagSource = 'manual' | 'rule';

/** A Category as a classification shows it, with its group. */
export interface ClassificationCategory {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
  groupType: CategoryGroupType;
}

/**
 * One part of a split Transaction's classification (ADR-0004): a signed amount in minor units
 * of the Transaction's Currency, a Category or a Transfer (ADR-0005), an optional Payee
 * (ADR-0006), Tags (by name, ignoring case) and a note.
 */
export interface SplitLine {
  id: string;
  amountMinor: number;
  /** The line's own Payee; null when it takes its Transaction's (always null on a Transfer line). */
  payee: PayeeRef | null;
  /** What the line reports under: its own Payee, else its Transaction's. */
  reportedPayee: PayeeRef | null;
  /** Null when the line is a Transfer side (or, once unlinked, has neither). */
  category: ClassificationCategory | null;
  /** The Transfer this line is one side of; null when it is not in a Transfer. */
  transferId: string | null;
  /** The Tranche the line names: one it repays, on its loan Account, or pays Mortgage interest for. */
  tranche: TrancheRef | null;
  tags: { id: string; name: string }[];
  note: string | null;
}

export interface Classification {
  transactionId: string;
  payee: PayeeRef | null;
  /** Always null for a split Transaction: its Split lines hold the Categories. */
  category: ClassificationCategory | null;
  /** The Tranche it repays (on its loan Account) or pays Mortgage interest for; never when split. */
  tranche: TrancheRef | null;
  /** By name, ignoring case. */
  tags: { id: string; name: string; source: TagSource }[];
  notes: string | null;
  /** Fields Rules may not write, in CLASSIFICATION_FIELDS order. */
  lockedFields: ClassificationField[];
  /** The Split lines in their order; empty when the Transaction is not split. */
  splitLines: SplitLine[];
}

const optionalId = z.string().nullable().optional();

const changesInput = z
  .object({
    /** The Payee to set; null clears it. */
    payeeId: optionalId,
    /** Or the Payee's name: an existing Payee (ignoring case), or a new one. */
    payeeName: payeeName.nullable().optional(),
    categoryId: optionalId,
    /** The Tranche it repays or pays Mortgage interest for; null clears it. */
    trancheId: optionalId,
    /** The full set of Tags; for a Rule, the Tags to add. */
    tagIds: z.array(z.string()).optional(),
    /** Or Tags by name, creating the missing ones. */
    tagNames: z.array(tagName).optional(),
    notes: z
      .string()
      .trim()
      .max(MAX_NOTES_LENGTH, `Notes must be at most ${MAX_NOTES_LENGTH} characters`)
      .transform((notes) => notes || null)
      .nullable()
      .optional(),
  })
  .strict()
  .refine((input) => input.payeeId === undefined || input.payeeName === undefined, {
    message: 'Give the Payee by id or by name, not both',
  })
  .refine((input) => input.tagIds === undefined || input.tagNames === undefined, {
    message: 'Give the Tags by id or by name, not both',
  });

/** The fields to change; absent fields are left alone. */
export type ClassificationChanges = z.input<typeof changesInput>;
type ParsedChanges = z.output<typeof changesInput>;

export interface ApplyOptions {
  /**
   * `manual`: writes every given field and locks it; the given Tags replace the current ones.
   * `rule`: skips locked fields, locks nothing, and adds the given Tags.
   */
  by: TagSource;
}

const fieldList = z.array(
  z.enum(CLASSIFICATION_FIELDS, { error: 'Fields must be Payee, Category, Tags or Notes' }),
);

const SELECT_CLASSIFICATION = `
  SELECT t.id AS "transactionId",
         CASE WHEN p.id IS NULL THEN NULL
              ELSE json_build_object('id', p.id, 'name', p.name) END AS payee,
         CASE WHEN c.id IS NULL THEN NULL
              ELSE json_build_object('id', c.id, 'name', c.name, 'groupId', g.id,
                'groupName', g.name, 'groupType', g.type) END AS category,
         ${SELECT_TRANCHE_REF('t')} AS tranche,
         coalesce((SELECT json_agg(json_build_object('id', tg.id, 'name', tg.name,
                     'source', tt.source) ORDER BY lower(tg.name), tg.id)
                   FROM transaction_tag tt JOIN tag tg ON tg.id = tt.tag_id
                   WHERE tt.transaction_id = t.id), '[]'::json) AS tags,
         t.notes, t.locked_fields AS "lockedFields",
         coalesce((SELECT json_agg(json_build_object('id', sl.id, 'amountMinor', sl.amount_minor,
                     'category', CASE WHEN sc.id IS NULL THEN NULL
                       ELSE json_build_object('id', sc.id, 'name', sc.name,
                         'groupId', sg.id, 'groupName', sg.name, 'groupType', sg.type) END,
                     'transferId', sl.transfer_id,
                     'tranche', ${SELECT_TRANCHE_REF('sl')},
                     'payee', CASE WHEN lp.id IS NULL THEN NULL
                       ELSE json_build_object('id', lp.id, 'name', lp.name) END,
                     'reportedPayee', CASE WHEN rp.id IS NULL THEN NULL
                       ELSE json_build_object('id', rp.id, 'name', rp.name) END,
                     'tags', coalesce((SELECT json_agg(json_build_object('id', lt.id,
                                 'name', lt.name) ORDER BY lower(lt.name), lt.id)
                               FROM split_line_tag slt JOIN tag lt ON lt.id = slt.tag_id
                               WHERE slt.split_line_id = sl.id), '[]'::json),
                     'note', sl.note) ORDER BY sl.position)
                   FROM split_line sl
                   LEFT JOIN category sc ON sc.id = sl.category_id
                   LEFT JOIN category_group sg ON sg.id = sc.group_id
                   LEFT JOIN payee lp ON lp.id = sl.payee_id
                   LEFT JOIN payee rp ON rp.id = ${REPORTED_PAYEE_ID}
                   WHERE sl.transaction_id = t.id), '[]'::json) AS "splitLines"
  FROM "transaction" t
  LEFT JOIN payee p ON p.id = t.payee_id
  LEFT JOIN category c ON c.id = t.category_id
  LEFT JOIN category_group g ON g.id = c.group_id`;

/** The classification of each given Transaction (those that exist), in no particular order. */
export async function loadClassifications(
  db: Queryable,
  transactionIds: readonly string[],
): Promise<Classification[]> {
  const result = await db.query<Classification>(
    `${SELECT_CLASSIFICATION} WHERE t.id = ANY($1::uuid[])`,
    [transactionIds],
  );
  return result.rows;
}

/** What History records about a Transaction's classification: readable names. */
export function classificationSnapshot(classification: Classification): HistorySnapshot {
  const { payee, category, tranche, tags, notes, lockedFields, splitLines } = classification;
  return {
    payee: payee?.name ?? null,
    category: category ? categoryLabel(category) : null,
    // Left out unless it names a Tranche, so other Transactions record as before.
    ...(tranche === null ? {} : { tranche: tranche.name }),
    tags: tags.map((tag) => tag.name),
    notes,
    lockedFields: [...lockedFields],
    // undefined when not split: JSON leaves the key out, so unsplit Transactions record as before.
    split:
      splitLines.length === 0
        ? undefined
        : splitLines.map((line) => ({
            amountMinor: line.amountMinor,
            category: line.category ? categoryLabel(line.category) : null,
            // Left out unless the line is a Transfer side, so other lines record as before.
            ...(line.transferId === null ? {} : { transferId: line.transferId }),
            // Left out unless the line names its own Payee (ADR-0006), as for transferId.
            ...(line.payee === null ? {} : { payee: line.payee.name }),
            ...(line.tranche === null ? {} : { tranche: line.tranche.name }),
            tags: line.tags.map((tag) => tag.name),
            note: line.note,
          })),
  };
}

/**
 * What History records when Transactions are deleted: the bank fields plus the
 * classification (Payee, Category, Tags as readable names), so a deletion loses nothing
 * (story 111). Call it before the DELETE: Tags go with the Transaction.
 */
export async function deletionSnapshots(
  db: Queryable,
  transactions: readonly Transaction[],
): Promise<Map<string, HistorySnapshot>> {
  const classifications = await loadClassifications(
    db,
    transactions.map((transaction) => transaction.id),
  );
  const byId = new Map(classifications.map((c) => [c.transactionId, c]));
  return new Map(
    transactions.map((transaction) => {
      const classification = byId.get(transaction.id);
      return [
        transaction.id,
        {
          ...transactionSnapshot(transaction),
          ...(classification ? classificationSnapshot(classification) : {}),
        },
      ];
    }),
  );
}

/**
 * Runs `change` on Transactions' classification inside an open mutation, then records how each
 * of them changed (one History entry per changed field, in the scope's Batch). Merges and
 * deletes of Payees, Categories and Tags use it.
 */
export async function recordClassificationChanges<T>(
  scope: Pick<MutationScope, 'tx' | 'history'>,
  transactionIds: readonly string[],
  change: () => Promise<T>,
): Promise<T> {
  return (await recordChangedClassifications(scope, transactionIds, change)).result;
}

/** What `recordChangedClassifications` returns: the change's result, and whom it changed. */
export interface RecordedClassificationChanges<T> {
  result: T;
  /** The Transactions with at least one value (not a lock) that differs after the change. */
  changedIds: string[];
}

/** A snapshot's values without its locks, as comparable text. */
const valuesOf = (snapshot: HistorySnapshot): string =>
  JSON.stringify(Object.entries(snapshot).filter(([field]) => field !== 'lockedFields'));

/**
 * `recordClassificationChanges`, also telling which Transactions the change gave a different
 * Payee, Category, Tags, notes or Split. A change of locks alone doesn't count.
 */
export async function recordChangedClassifications<T>(
  scope: Pick<MutationScope, 'tx' | 'history'>,
  transactionIds: readonly string[],
  change: () => Promise<T>,
): Promise<RecordedClassificationChanges<T>> {
  await scope.tx.query('SELECT 1 FROM "transaction" WHERE id = ANY($1::uuid[]) FOR UPDATE', [
    transactionIds,
  ]);
  const before = await loadClassifications(scope.tx, transactionIds);
  const result = await change();
  const after = new Map(
    (await loadClassifications(scope.tx, transactionIds)).map((row) => [row.transactionId, row]),
  );
  const changes = before.map((old) => {
    const now = after.get(old.transactionId);
    return {
      entityId: old.transactionId,
      before: classificationSnapshot(old),
      after: now ? classificationSnapshot(now) : null,
    };
  });
  await scope.history.recordMany('transaction', changes);
  const changedIds = changes
    .filter(({ before: old, after: now }) => now === null || valuesOf(old) !== valuesOf(now))
    .map((entry) => entry.entityId);
  return { result, changedIds };
}

const transactionId = z.uuid();

/** Locks one Transaction FOR UPDATE inside a mutation; NotFoundError when it doesn't exist. */
export async function lockTransaction(scope: MutationScope, id: string): Promise<Transaction> {
  const notFound = new NotFoundError('Transaction not found');
  if (!transactionId.safeParse(id).success) throw notFound;
  const result = await scope.tx.query<Transaction>(
    `${SELECT_TRANSACTION} WHERE t.id = $1 FOR UPDATE`,
    [id],
  );
  const transaction = result.rows[0];
  if (!transaction) throw notFound;
  return transaction;
}

export async function requireClassification(db: Queryable, id: string): Promise<Classification> {
  const [classification] = await loadClassifications(db, [id]);
  if (!classification) throw new NotFoundError('Transaction not found');
  return classification;
}

/** The fields the changes touch. */
function editedFields(changes: ParsedChanges): ClassificationField[] {
  const touched: Record<ClassificationField, boolean> = {
    payee: changes.payeeId !== undefined || changes.payeeName !== undefined,
    category: changes.categoryId !== undefined,
    tags: changes.tagIds !== undefined || changes.tagNames !== undefined,
    notes: changes.notes !== undefined,
  };
  return CLASSIFICATION_FIELDS.filter((field) => touched[field]);
}

async function resolvePayeeId(
  scope: MutationScope,
  changes: ParsedChanges,
): Promise<string | null> {
  if (changes.payeeName) return (await findOrCreatePayee(scope, changes.payeeName)).id;
  if (changes.payeeId) return (await findPayee(scope.tx, changes.payeeId)).id;
  return null;
}

async function resolveTagIds(scope: MutationScope, changes: ParsedChanges): Promise<string[]> {
  if (changes.tagNames) return (await findOrCreateTags(scope, changes.tagNames)).map((t) => t.id);
  const tags = [];
  for (const id of changes.tagIds ?? []) tags.push((await findTag(scope.tx, id)).id);
  return tags;
}

async function writeTags(
  scope: MutationScope,
  id: string,
  tagIds: readonly string[],
  by: TagSource,
): Promise<void> {
  if (by === 'manual') {
    await scope.tx.query('DELETE FROM transaction_tag WHERE transaction_id = $1', [id]);
  }
  await scope.tx.query(
    `INSERT INTO transaction_tag (transaction_id, tag_id, source)
     SELECT $1, tag_id, $3 FROM unnest($2::uuid[]) AS tag_id
     ON CONFLICT (transaction_id, tag_id) DO NOTHING`,
    [id, [...new Set(tagIds)], by],
  );
}

/** Writes one field's new value. */
async function writeField(
  scope: MutationScope,
  { id, transferId }: Pick<Transaction, 'id' | 'transferId'>,
  field: ClassificationField,
  changes: ParsedChanges,
  by: TagSource,
): Promise<void> {
  const { tx } = scope;
  switch (field) {
    case 'payee':
      await tx.query('UPDATE "transaction" SET payee_id = $1 WHERE id = $2', [
        await resolvePayeeId(scope, changes),
        id,
      ]);
      return;
    case 'category': {
      const categoryId = changes.categoryId
        ? (await findCategory(tx, changes.categoryId)).id
        : null;
      // The Transaction row is locked, so its Transfer link can't change under this check.
      if (categoryId && transferId !== null) {
        throw new ValidationError("A Transfer can't have a Category");
      }
      await tx.query('UPDATE "transaction" SET category_id = $1 WHERE id = $2', [categoryId, id]);
      return;
    }
    case 'tags':
      await writeTags(scope, id, await resolveTagIds(scope, changes), by);
      return;
    case 'notes':
      await tx.query('UPDATE "transaction" SET notes = $1 WHERE id = $2', [
        changes.notes ?? null,
        id,
      ]);
  }
}

/**
 * Names the Tranche `trancheId` (null: none) on the Transaction: one held in its own loan Account,
 * or as Mortgage interest under an Expense Category; when not given, drops a Tranche its Category
 * no longer allows. Runs after the Category is written.
 */
async function writeTranche(
  { tx }: MutationScope,
  { id, accountId, currency }: Pick<Transaction, 'id' | 'accountId' | 'currency'>,
  trancheId: string | null | undefined,
): Promise<void> {
  if (trancheId === undefined) {
    await tx.query(
      `UPDATE "transaction" t SET tranche_id = NULL
        WHERE t.id = $1 AND t.tranche_id IS NOT NULL
          AND NOT ${NAMES_OWN_TRANCHE('t', 't.account_id')}
          AND NOT EXISTS (SELECT 1 FROM category c JOIN category_group g ON g.id = c.group_id
                           WHERE c.id = t.category_id AND g.type = 'expense')`,
      [id],
    );
    return;
  }
  const result = await tx.query<{ groupType: CategoryGroupType }>(
    `SELECT g.type AS "groupType" FROM "transaction" t
       JOIN category c ON c.id = t.category_id JOIN category_group g ON g.id = c.group_id
      WHERE t.id = $1`,
    [id],
  );
  const groupType = result.rows[0]?.groupType ?? null;
  const resolved = await resolveTrancheId(tx, trancheId, {
    accountId,
    groupType,
    currency,
    what: 'Transaction',
  });
  await tx.query('UPDATE "transaction" SET tranche_id = $1 WHERE id = $2', [resolved, id]);
}

/**
 * Classifies one Transaction inside an open mutation and records the change in its Batch.
 * See ApplyOptions for how a manual edit and a Rule differ.
 */
export async function applyClassification(
  scope: MutationScope,
  id: string,
  changes: ClassificationChanges,
  { by }: ApplyOptions,
): Promise<Classification> {
  const transaction = await lockTransaction(scope, id);
  refuseBankFieldChanges(transaction, changes as Partial<Transaction>);
  const values = parseInput(changesInput, changes);
  const before = await requireClassification(scope.tx, id);
  const locked = new Set<ClassificationField>(before.lockedFields);
  const isSplit = before.splitLines.length > 0;
  // A Rule never writes a locked field, nor a split Transaction's Category (ADR-0004).
  const fields = editedFields(values).filter(
    (field) => by === 'manual' || !(locked.has(field) || (field === 'category' && isSplit)),
  );
  if (fields.includes('category')) await refuseSplitCategoryChange(scope.tx, [id]);

  for (const field of fields) await writeField(scope, transaction, field, values, by);
  await writeTranche(scope, transaction, values.trancheId);
  if (by === 'manual') {
    const lockedFields = CLASSIFICATION_FIELDS.filter((f) => locked.has(f) || fields.includes(f));
    await scope.tx.query('UPDATE "transaction" SET locked_fields = $1 WHERE id = $2', [
      lockedFields,
      id,
    ]);
  }

  const after = await requireClassification(scope.tx, id);
  await scope.history.record(
    'transaction',
    id,
    classificationSnapshot(before),
    classificationSnapshot(after),
  );
  return after;
}

export async function getClassification(ctx: ServiceContext, id: string): Promise<Classification> {
  if (!transactionId.safeParse(id).success) throw new NotFoundError('Transaction not found');
  return requireClassification(ctx.db, id);
}

/**
 * Edits a Transaction's Payee, Category, Tags and notes by hand (spec 63). Every given field
 * is locked against the Rules (spec 64); absent fields are left alone.
 */
export async function editClassification(
  ctx: ServiceContext,
  id: string,
  changes: ClassificationChanges,
): Promise<Classification> {
  return mutate(ctx, (scope) => applyClassification(scope, id, changes, { by: 'manual' }));
}

/** Hands fields back to the Rules (spec 65). Their values stay until a Rule changes them. */
export async function unlockFields(
  ctx: ServiceContext,
  id: string,
  fields: readonly ClassificationField[],
): Promise<Classification> {
  const unlock = new Set(parseInput(fieldList, fields));
  return mutate(ctx, async (scope) => {
    await lockTransaction(scope, id);
    const before = await requireClassification(scope.tx, id);
    const lockedFields = before.lockedFields.filter((field) => !unlock.has(field));
    await scope.tx.query('UPDATE "transaction" SET locked_fields = $1 WHERE id = $2', [
      lockedFields,
      id,
    ]);
    const after = await requireClassification(scope.tx, id);
    await scope.history.record(
      'transaction',
      id,
      classificationSnapshot(before),
      classificationSnapshot(after),
    );
    return after;
  });
}
