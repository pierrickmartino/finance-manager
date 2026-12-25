import type { Queryable } from '@/server/db/client';
import { createAccount, type Account, type AccountInput } from '@/server/services/accounts';
import { createBank } from '@/server/services/banks';
import type { ServiceContext } from '@/server/services/context';

/** An Account at its own Bank; a current one in CHF, opened at zero, unless `input` says more. */
export async function openTestAccount(
  ctx: ServiceContext,
  name: string,
  input: Partial<AccountInput> = {},
): Promise<Account> {
  const bank = await createBank(ctx, { name: `Bank ${name}` });
  return createAccount(ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    iban: null,
    kind: 'current',
    openingBalanceMinor: 0,
    ...input,
  });
}

/** What an Import covers, and the balance it closes on, as a camt.053 file states them. */
export interface SeedStatement {
  from?: string | null;
  /** Null, with `from` null and no Transactions: the Import covers no day. */
  to: string | null;
  balanceMinor?: number | null;
  importedAt?: string;
}

/** A committed Import with no Transactions of its own. */
export async function seedStatement(
  db: Queryable,
  accountId: string,
  { from = '2025-01-01', to, balanceMinor = null, importedAt = '2026-02-01' }: SeedStatement,
): Promise<void> {
  await db.query(
    `INSERT INTO import (account_id, file_name, import_format, added_count, duplicate_count,
       reconciliation_status, reconciliation, statement_from, statement_to,
       closing_balance_minor, imported_at)
     VALUES ($1, 'statement.xml', 'camt053', 0, 0, 'ok', '{}', $2, $3, $4, $5)`,
    [accountId, from, to, balanceMinor, importedAt],
  );
}
