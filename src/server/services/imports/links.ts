import type { Queryable } from '@/server/db/client';
import type { MutationScope } from '../context';
import { ValidationError } from '../errors';
import { beforeOpeningRefusal } from '../transactions/manual';
import { SELECT_TRANSACTION, transactionSnapshot, type Transaction } from '../transactions/model';
import type { ChosenLink } from './manual-matches';
import type { PreviewEntry } from './pipeline';

type Scope = Pick<MutationScope, 'tx' | 'history'>;

async function loadByIds(tx: Queryable, ids: readonly string[]): Promise<Map<string, Transaction>> {
  const result = await tx.query<Transaction>(`${SELECT_TRANSACTION} WHERE t.id = ANY($1::uuid[])`, [
    ids,
  ]);
  return new Map(result.rows.map((row) => [row.id, row]));
}

/** Records how each Transaction changed since `before`, in the scope's Batch. */
async function recordChanges(scope: Scope, before: readonly Transaction[]): Promise<void> {
  const after = await loadByIds(
    scope.tx,
    before.map((transaction) => transaction.id),
  );
  await scope.history.recordMany(
    'transaction',
    before.map((transaction) => ({
      entityId: transaction.id,
      before: transactionSnapshot(transaction),
      after: transactionSnapshot(after.get(transaction.id)!),
    })),
  );
}

/**
 * Gives each linked Manual transaction its row's bank fields, Fingerprint and Import (ADR-0049),
 * keeping its classification. What the user had typed is saved for `undoImport`. The Account
 * must be locked and the Import saved.
 */
export async function linkTransactions(
  scope: Scope,
  importId: string,
  links: readonly ChosenLink<PreviewEntry>[],
): Promise<void> {
  const { tx } = scope;
  for (const { entry, transaction } of links) {
    await tx.query(
      `INSERT INTO import_link (transaction_id, import_id, typed_booking_date, typed_description,
         typed_counterparty_name)
       SELECT id, $2, booking_date, raw_description, counterparty_name
       FROM "transaction" WHERE id = $1`,
      [transaction.id, importId],
    );
    await tx.query(
      `UPDATE "transaction"
       SET import_id = $2, is_manual = false, booking_date = $3, value_date = $4,
           fingerprint = $5, bank_reference = $6, raw_description = $7, counterparty_name = $8,
           counterparty_iban = $9, payment_reference = $10, bundled_details = $11
       WHERE id = $1`,
      [
        transaction.id,
        importId,
        entry.bookingDate,
        entry.valueDate,
        entry.fingerprint,
        entry.bankReference,
        entry.rawDescription,
        entry.counterpartyName,
        entry.counterpartyIban,
        entry.paymentReference,
        entry.bundledDetails === null ? null : JSON.stringify(entry.bundledDetails),
      ],
    );
  }
  await recordChanges(
    scope,
    links.map((link) => link.transaction),
  );
}

interface TypedTransaction {
  id: string;
  bookingDate: string;
}

/** The Transactions an Import linked and that still exist, with the dates the user had typed. */
async function findLinkedTransactions(
  tx: Queryable,
  importId: string,
): Promise<TypedTransaction[]> {
  const result = await tx.query<TypedTransaction>(
    `SELECT transaction_id AS id, typed_booking_date AS "bookingDate"
     FROM import_link WHERE import_id = $1`,
    [importId],
  );
  return result.rows;
}

/**
 * Turns an undone Import's linked Transactions back into the Manual transactions the user typed.
 * Their classification stays as it is. The Account must be locked and the Import already marked
 * undone: the database refuses the change otherwise. Refused when a typed date is now before
 * the Account's opening balance, which would then count that Transaction twice.
 */
export async function unlinkTransactions(
  scope: Scope,
  importId: string,
  account: { openingDate: string | null },
): Promise<void> {
  const { tx } = scope;
  const linked = await findLinkedTransactions(tx, importId);
  if (linked.length === 0) return;
  for (const { bookingDate } of linked) {
    const refusal = beforeOpeningRefusal(account, bookingDate);
    if (refusal) {
      throw new ValidationError(
        `This Import can't be undone: it would bring back a Manual transaction dated ${bookingDate}. ${refusal}`,
      );
    }
  }
  const before = await loadByIds(
    tx,
    linked.map(({ id }) => id),
  );
  await tx.query(
    `UPDATE "transaction" t
     SET is_manual = true, import_id = NULL, booking_date = l.typed_booking_date,
         value_date = NULL, fingerprint = NULL, bank_reference = NULL,
         raw_description = l.typed_description, counterparty_name = l.typed_counterparty_name,
         counterparty_iban = NULL, payment_reference = NULL, bundled_details = NULL
     FROM import_link l
     WHERE l.transaction_id = t.id AND l.import_id = $1`,
    [importId],
  );
  await recordChanges(scope, [...before.values()]);
  await tx.query('DELETE FROM import_link WHERE import_id = $1', [importId]);
}
