import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { getOpeningBalance, setOpeningBalance } from '../accounts';
import { mutate, type ServiceContext } from '../context';
import { NotFoundError, parseInput, ValidationError } from '../errors';
import { applyRuleAssignments } from '../rules/apply';
import { linkPair } from '../transfers/link';
import { transactionSide } from '../transfers/sides';
import {
  SELECT_TRANSACTION,
  TRANSACTION_ORDER,
  transactionSnapshot,
  type Transaction,
} from '../transactions/model';
import type { ParsedStatement } from './parsers';
import { linkTransactions } from './links';
import type { ManualMatchDecisions } from './manual-matches';
import {
  buildPreview,
  parseFile,
  undecidedEntries,
  type ImportAccount,
  type ImportChoices,
  type NearDuplicateDecisions,
  type PreviewBody,
  type PreviewEntry,
  type UploadedFile,
} from './pipeline';
import {
  findImport,
  id,
  importSnapshot,
  SELECT_IMPORT,
  type Import,
  type OpeningChange,
} from './model';

export type {
  EntryStatus,
  ImportChoices,
  NearDuplicateDecision,
  NearDuplicateDecisions,
  PreviewEntry,
  UploadedFile,
} from './pipeline';
export type { BalanceCheck, Reconciliation, RunningBalanceBreak } from './reconcile';
export type { Import } from './model';
export type { ManualMatchDecision, ManualMatchDecisions } from './manual-matches';
export type { ImportTransferCandidate } from '../transfers/candidates';
export { deleteImportedTransaction, undoImport } from './undo';

/** Largest bank file accepted, in bytes. Monthly exports are a few tens of kilobytes. */
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
/** Previews nobody commits or discards are dropped after this long. */
const PREVIEW_TTL = '1 day';
const MAX_FILE_NAME_LENGTH = 255;

/** A previewed, not yet committed Import (spec 20). Nothing is saved until it is committed. */
export interface ImportPreview extends PreviewBody {
  id: string;
  accountId: string;
  fileName: string;
}

export interface PreviewImportInput extends UploadedFile {
  accountId: string;
}

export interface CommitImportInput {
  previewId: string;
  /** Use the opening balance the preview proposes (Account with no history). Default true. */
  acceptOpeningBalance?: boolean;
  /** Keep or skip per near-duplicate, keyed by its Fingerprint. Unlisted ones are skipped. */
  nearDuplicateDecisions?: NearDuplicateDecisions;
  /**
   * Link, add or skip per entry with a Manual match, keyed by its Fingerprint. Each such entry
   * needs one: the commit is refused otherwise.
   */
  manualMatchDecisions?: ManualMatchDecisions;
  /**
   * The Transfer candidates the user confirmed: per entry Fingerprint, the id of the existing
   * Transaction to link it with. Entries not listed are linked to nothing (spec 87).
   */
  transferDecisions?: TransferDecisions;
}

export type TransferDecisions = Readonly<Record<string, string>>;

const previewImportInput = z.object({
  accountId: z.uuid({ error: 'Account is required' }),
  fileName: z
    .string()
    .trim()
    .min(1, 'File name is required')
    .max(MAX_FILE_NAME_LENGTH, `File name must be at most ${MAX_FILE_NAME_LENGTH} characters`),
  content: z
    .instanceof(Uint8Array, { error: 'Choose a file to import' })
    .refine((bytes) => bytes.length > 0, 'The file is empty')
    .refine(
      (bytes) => bytes.length <= MAX_IMPORT_FILE_BYTES,
      `The file is larger than ${MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB`,
    ),
});

const commitImportInput = z.object({
  previewId: z.uuid({ error: 'Import preview not found' }),
  acceptOpeningBalance: z.boolean().default(true),
  nearDuplicateDecisions: z.record(z.string(), z.enum(['keep', 'skip'])).default({}),
  manualMatchDecisions: z
    .record(z.string(), z.union([z.enum(['add', 'skip']), z.object({ link: z.uuid() })]))
    .default({}),
  transferDecisions: z
    .record(z.string(), z.uuid({ error: 'This Transaction is no longer a Transfer candidate' }))
    .default({}),
});

/**
 * The confirmed other side of each added entry, keyed by Fingerprint. A confirmation must name
 * one of the entry's current candidates: the preview was rebuilt, so a Transaction linked or
 * deleted since no longer qualifies.
 */
function confirmedTransfers(
  added: readonly PreviewEntry[],
  decisions: Readonly<Record<string, string>>,
): Map<string, string> {
  const confirmed = new Map<string, string>();
  for (const entry of added) {
    const chosen = decisions[entry.fingerprint];
    if (!chosen) continue;
    if (!entry.transferCandidates.some((candidate) => candidate.transaction.id === chosen)) {
      throw new ValidationError(
        `The Transaction chosen for the entry of ${entry.bookingDate} is no longer a Transfer candidate`,
      );
    }
    confirmed.set(entry.fingerprint, chosen);
  }
  return confirmed;
}

/** Skipping by default could drop a movement, and adding by default could double one. */
function refuseUndecided(entries: readonly PreviewEntry[], decisions: ManualMatchDecisions): void {
  const { length } = undecidedEntries(entries, decisions);
  if (length === 0) return;
  throw new ValidationError(
    `Choose Link, Add as new or Skip for every row that may be a Manual transaction (${length} left)`,
  );
}

const PREVIEW_NOT_FOUND = 'This Import preview no longer exists. Upload the file again.';

async function findImportAccount(
  db: Queryable,
  accountId: string,
  lock = false,
): Promise<ImportAccount> {
  const result = await db.query<ImportAccount>(
    `SELECT id, currency, iban, import_format AS "importFormat", opening_date AS "openingDate"
     FROM account WHERE id = $1
     ${lock ? 'FOR UPDATE' : ''}`,
    [accountId],
  );
  const account = result.rows[0];
  if (!account) throw new NotFoundError('Account not found');
  return account;
}

interface StoredPreview {
  id: string;
  accountId: string;
  fileName: string;
  statement: ParsedStatement;
}

async function findPreview(db: Queryable, previewId: string, lock = false): Promise<StoredPreview> {
  if (!id.safeParse(previewId).success) throw new NotFoundError(PREVIEW_NOT_FOUND);
  const result = await db.query<StoredPreview>(
    `SELECT id, account_id AS "accountId", file_name AS "fileName", statement
     FROM import_preview WHERE id = $1 ${lock ? 'FOR UPDATE' : ''}`,
    [previewId],
  );
  const preview = result.rows[0];
  if (!preview) throw new NotFoundError(PREVIEW_NOT_FOUND);
  return preview;
}

/**
 * Previews an Import (spec 18-27): parses the file with the Account's Import format, rejects a
 * file of another format or Account, Fingerprints and classifies every entry, reconciles, and
 * stores the parsed file server-side until it is committed or discarded. Saves no Transaction.
 */
export async function previewImport(
  ctx: ServiceContext,
  input: PreviewImportInput,
): Promise<ImportPreview> {
  const values = parseInput(previewImportInput, input);
  if (!id.safeParse(values.accountId).success) throw new NotFoundError('Account not found');
  const account = await findImportAccount(ctx.db, values.accountId);
  const statement = parseFile(account, values);
  const body = await buildPreview(ctx.db, account, statement);
  await ctx.db.query(`DELETE FROM import_preview WHERE created_at < now() - $1::interval`, [
    PREVIEW_TTL,
  ]);
  const stored = await ctx.db.query<{ id: string }>(
    `INSERT INTO import_preview (account_id, file_name, statement) VALUES ($1, $2, $3) RETURNING id`,
    [account.id, values.fileName, JSON.stringify(statement)],
  );
  return { id: stored.rows[0]!.id, accountId: account.id, fileName: values.fileName, ...body };
}

/** A stored preview, rebuilt against the Account's current Transactions with the given choices. */
export async function getImportPreview(
  ctx: ServiceContext,
  previewId: string,
  choices: ImportChoices = {},
): Promise<ImportPreview> {
  const preview = await findPreview(ctx.db, previewId);
  const account = await findImportAccount(ctx.db, preview.accountId);
  const body = await buildPreview(ctx.db, account, preview.statement, choices);
  return { id: preview.id, accountId: preview.accountId, fileName: preview.fileName, ...body };
}

/** Drops a preview without importing anything. */
export async function discardImport(ctx: ServiceContext, previewId: string): Promise<void> {
  await findPreview(ctx.db, previewId);
  await ctx.db.query('DELETE FROM import_preview WHERE id = $1', [previewId]);
}

async function insertTransaction(
  tx: Queryable,
  account: ImportAccount,
  importId: string,
  entry: PreviewEntry,
): Promise<Transaction> {
  const result = await tx.query<Transaction>(
    `WITH t AS (
       INSERT INTO "transaction" (account_id, import_id, is_manual, booking_date, value_date,
         amount_minor, currency, fingerprint, bank_reference, raw_description, counterparty_name,
         counterparty_iban, payment_reference, bundled_details)
       VALUES ($1, $2, false, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *)
     ${SELECT_TRANSACTION.replace('FROM "transaction" t', 'FROM t')}`,
    [
      account.id,
      importId,
      entry.bookingDate,
      entry.valueDate,
      entry.amountMinor,
      account.currency,
      entry.fingerprint,
      entry.bankReference,
      entry.rawDescription,
      entry.counterpartyName,
      entry.counterpartyIban,
      entry.paymentReference,
      entry.bundledDetails === null ? null : JSON.stringify(entry.bundledDetails),
    ],
  );
  return result.rows[0]!;
}

/**
 * Commits a previewed Import in one database transaction (spec 31): the Import, its new
 * Transactions with the classification the Rules gave them in the preview, and the proposed
 * opening balance when accepted, all in one History Batch. Its actor is the Import, except for
 * classification changes, whose actor is the Rule that made each. The preview is rebuilt first, so Transactions committed since the
 * preview was made are skipped as duplicates rather than added twice.
 */
export async function commitImport(ctx: ServiceContext, input: CommitImportInput): Promise<Import> {
  const values = parseInput(commitImportInput, input);
  const importId = randomUUID();
  return mutate({ ...ctx, actor: { type: 'import', id: importId } }, async (scope) => {
    const { tx, history } = scope;
    const stored = await findPreview(tx, values.previewId, true);
    const account = await findImportAccount(tx, stored.accountId, true);
    const preview = await buildPreview(tx, account, stored.statement, {
      nearDuplicates: values.nearDuplicateDecisions,
      manualMatches: values.manualMatchDecisions,
    });
    const { statement, reconciliation, entries, added, linked } = preview;
    refuseUndecided(entries, values.manualMatchDecisions);
    const transfers = confirmedTransfers(added, values.transferDecisions);

    await tx.query(
      `INSERT INTO import (id, account_id, file_name, import_format, statement_from, statement_to,
         opening_balance_minor, closing_balance_minor, added_count, linked_count,
         duplicate_count, reconciliation_status, reconciliation)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        importId,
        account.id,
        stored.fileName,
        account.importFormat,
        statement.from,
        statement.to,
        statement.openingBalanceMinor,
        statement.closingBalanceMinor,
        added.length,
        linked.length,
        entries.length - added.length - linked.length,
        reconciliation.status,
        JSON.stringify(reconciliation),
      ],
    );
    const created = await findImport(tx, importId);
    await history.record('import', importId, null, importSnapshot(created));

    await linkTransactions(scope, importId, linked);
    const inserted: Transaction[] = [];
    for (const entry of added) inserted.push(await insertTransaction(tx, account, importId, entry));
    await history.recordMany(
      'transaction',
      inserted.map((transaction) => ({
        entityId: transaction.id,
        before: null,
        after: transactionSnapshot(transaction),
      })),
    );
    for (const { entry, transaction } of linked) {
      if (entry.classification) {
        await applyRuleAssignments(scope, transaction.id, entry.classification);
      }
    }
    for (const [index, entry] of added.entries()) {
      const transaction = inserted[index]!;
      const otherSide = transfers.get(entry.fingerprint);
      if (otherSide) {
        // A Transfer: no Rules, no Category (spec 77).
        await linkPair(scope, [transactionSide(transaction.id), transactionSide(otherSide)]);
      } else if (entry.classification) {
        await applyRuleAssignments(scope, transaction.id, entry.classification);
      }
    }
    if (preview.proposedOpeningBalance && values.acceptOpeningBalance) {
      const change: OpeningChange = {
        before: await getOpeningBalance(tx, account.id),
        after: preview.proposedOpeningBalance,
      };
      await setOpeningBalance({ tx, history }, account.id, change.after);
      await tx.query('UPDATE import SET opening_change = $2 WHERE id = $1', [
        importId,
        JSON.stringify(change),
      ]);
    }
    await tx.query('DELETE FROM import_preview WHERE id = $1', [stored.id]);
    return created;
  });
}

export async function getImport(ctx: ServiceContext, importId: string): Promise<Import> {
  return findImport(ctx.db, importId);
}

/** The Account's Imports, newest first (spec 32). */
export async function listImports(ctx: ServiceContext, accountId: string): Promise<Import[]> {
  if (!id.safeParse(accountId).success) throw new NotFoundError('Account not found');
  const result = await ctx.db.query<Import>(
    `${SELECT_IMPORT} WHERE i.account_id = $1 ORDER BY i.imported_at DESC, i.id`,
    [accountId],
  );
  return result.rows;
}

/** The Transactions an Import added, by booking date in the bank's order. */
export async function listImportTransactions(
  ctx: ServiceContext,
  importId: string,
): Promise<Transaction[]> {
  await findImport(ctx.db, importId);
  const result = await ctx.db.query<Transaction>(
    `${SELECT_TRANSACTION} WHERE t.import_id = $1 ORDER BY ${TRANSACTION_ORDER}`,
    [importId],
  );
  return result.rows;
}
