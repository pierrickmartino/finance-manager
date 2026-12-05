import type { LedgerList } from '@/lib/accounts/links';
import { locateInAccountLedger } from '@/server/services/accounts/ledger-locate';
import type { ServiceContext } from '@/server/services/context';
import { NotFoundError, ValidationError } from '@/server/services/errors';
import {
  locateTransaction,
  type LedgerPlace,
  type TransactionPlace,
} from '@/server/services/transactions';
import type { TransactionSearch } from '../search';

/**
 * Where the Transaction `id` sits in the Transactions list its detail was opened from
 * (`listSearch`, ADR-0013). Null with no list, or with one whose filters don't read or validate:
 * the detail then shows no Previous and Next, and "← Transactions" opens the list's first page.
 */
export async function locateInList(
  ctx: ServiceContext,
  listSearch: TransactionSearch | null,
  id: string,
): Promise<TransactionPlace | null> {
  if (!listSearch?.query) return null;
  try {
    return await locateTransaction(ctx, listSearch.query, id);
  } catch (error: unknown) {
    if (error instanceof ValidationError) return null;
    throw error;
  }
}

/**
 * Where the Transaction `id` sits in the Ledger its detail was opened from (`ledger`, ADR-0013),
 * over the Period it shows. Null with no Ledger, or with one of an Account that doesn't exist:
 * the detail then shows no Previous and Next.
 */
export async function locateInLedgerList(
  ctx: ServiceContext,
  ledger: LedgerList | null,
  id: string,
): Promise<LedgerPlace | null> {
  if (!ledger) return null;
  try {
    return await locateInAccountLedger(
      ctx,
      { accountId: ledger.accountId, preset: ledger.period },
      id,
    );
  } catch (error: unknown) {
    if (error instanceof ValidationError) return null;
    // An unknown Account; an unknown Transaction is the detail's own Not found.
    if (error instanceof NotFoundError) return null;
    throw error;
  }
}
