import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createAccount, type Account } from '@/server/services/accounts';
import {
  readLedger,
  type Ledger,
  type LedgerTransactionRow,
} from '@/server/services/accounts/ledger';
import { createBank } from '@/server/services/banks';
import type { ServiceContext } from '@/server/services/context';
import { commitImport, previewImport, type UploadedFile } from '@/server/services/imports';

/**
 * Shared fixtures for the Ledger's service tests (src/server/services/accounts/ledger*.test.ts).
 */

/** "Last 12 months" read on 31 October 2025: from 1 November 2024, twelve whole months. */
export const TODAY = '2025-10-31';

/** A CHF Account of its own Bank, opening at CHF 1'000 on 1 January 2024 unless told otherwise. */
export async function ledgerAccount(
  ctx: ServiceContext,
  name = 'Current',
  opening: { openingBalanceMinor?: number; openingDate?: string } = {},
): Promise<Account> {
  const bank = await createBank(ctx, { name: `Bank ${name}` });
  return createAccount(ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: opening.openingBalanceMinor ?? 100_000,
    openingDate: opening.openingDate ?? '2024-01-01',
  });
}

/**
 * The Account's Ledger over Last 12 months on `TODAY`; over All time, as in the app, for an Account
 * whose data starts later.
 */
export const lastTwelveMonths = (ctx: ServiceContext, accountId: string): Promise<Ledger> =>
  readLedger(ctx, { accountId, preset: 'rolling-12-months', today: TODAY });

/** The Ledger's Transaction rows, in Ledger order. */
export const transactionRows = (ledger: Ledger): LedgerTransactionRow[] =>
  ledger.rows.filter((row): row is LedgerTransactionRow => row.kind === 'transaction');

/** An import fixture file under test/fixtures/import, e.g. `bcge/bcge-chf-2025-10.xml`. */
export function importFixture(name: string): UploadedFile {
  const content = readFileSync(path.join(import.meta.dirname, '../fixtures/import', name));
  return { fileName: path.basename(name), content };
}

/** Previews and commits a file into the Account. */
export async function importFile(
  ctx: ServiceContext,
  target: Account,
  file: UploadedFile,
): Promise<void> {
  const preview = await previewImport(ctx, { accountId: target.id, ...file });
  await commitImport(ctx, { previewId: preview.id });
}
