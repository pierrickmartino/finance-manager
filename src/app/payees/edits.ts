import { transactionCountLabel } from '@/lib/text';
import type { Payee } from '@/server/services/payees/model';

/**
 * The question before merging `payee` into each other Payee, by Payee id: how many Transactions
 * move, and where.
 */
export function mergeConfirmations(payee: Payee, payees: readonly Payee[]): Record<string, string> {
  const count = transactionCountLabel(payee.transactionCount);
  return Object.fromEntries(
    payees
      .filter((target) => target.id !== payee.id)
      .map((target) => [
        target.id,
        `Move ${count} of "${payee.name}" to ${target.name} and delete "${payee.name}"?`,
      ]),
  );
}
