import type { Metadata } from 'next';
import Link from 'next/link';
import { accountHref } from '@/lib/accounts/links';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import { NotFoundError } from '@/server/services/errors';
import { getImport, listImportTransactions } from '@/server/services/imports';
import { deleteImportedTransactionAction, undoImportAction } from '../../../../imports/actions';
import { ConfirmActionButton } from '../../../../imports/confirm-action-button';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';

export const metadata: Metadata = { title: 'Import · Finance Manager' };

const CELL = 'px-3 py-2 text-left align-top';

interface ImportPageProps {
  params: Promise<{ id: string; importId: string }>;
}

/** What `read` returns, or the 404 page once the Import or its Account is gone. */
async function orNotFound<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/** What undoing the Import does to its Transactions, as the confirmation asks it. */
function undoQuestion(transactionCount: number, linkedCount: number): string {
  const consequence =
    linkedCount === 0
      ? `Its ${transactionCount} Transactions are deleted.`
      : 'The Transactions it added are deleted. The ones it linked become Manual again, with the date and description you typed.';
  return `Undo this Import? ${consequence} You can import the file again later.`;
}

/** One committed Import (spec 32-34): its Transactions, undo, and deleting one Transaction. */
export default async function ImportPage({ params }: ImportPageProps) {
  const { id, importId } = await params;
  const ctx = await getServiceContext();
  // All read at once, keyed by the ids: a missing Import or Account turns into the 404 page.
  const [found, account, transactions, fmt] = await orNotFound(
    Promise.all([
      getImport(ctx, importId),
      getAccount(ctx, id),
      listImportTransactions(ctx, importId),
      getFormatter(),
    ]),
  );
  // An Import is shown under its own Account only.
  if (found.accountId !== account.id) notFound();
  const money = (minor: number) => fmt.amount(minor, { currency: account.currency });
  const historyHref = `/history?entityType=import&entityId=${encodeURIComponent(found.id)}`;

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <Link
            transitionTypes={NAV_BACK}
            href={accountHref(account.id, { tab: 'manage' })}
            className="text-sm text-muted hover:underline"
          >
            ← {account.name}
          </Link>
          <h1 className={PAGE_TITLE_CLASS}>Import {found.fileName}</h1>
          <p className="text-sm text-ink-soft">
            Imported on {fmt.date(found.importedAt)} · {found.addedCount} added ·{' '}
            {found.linkedCount > 0 && <>{found.linkedCount} linked · </>}
            {found.duplicateCount} skipped
            {found.undoneAt && <> · Undone on {fmt.date(found.undoneAt)}</>}
          </p>
          <Link href={historyHref} className="text-sm underline">
            History of this Import
          </Link>
        </div>

        {!found.undoneAt && (
          <ConfirmActionButton
            label="Undo import"
            confirmMessage={undoQuestion(transactions.length, found.linkedCount)}
            action={undoImportAction.bind(null, found.id)}
          />
        )}

        {transactions.length === 0 ? (
          <p className="text-sm text-muted">
            {found.undoneAt ? 'This Import was undone.' : 'No Transactions left from this Import.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Transactions" className="w-full text-sm">
              <thead className="border-b border-rule">
                <tr>
                  <th className={CELL}>Booking date</th>
                  <th className={CELL}>Counterparty</th>
                  <th className={CELL}>Reference</th>
                  <th className={`${CELL} text-right`}>Amount</th>
                  <th className={CELL}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className={CELL}>{fmt.date(transaction.bookingDate)}</td>
                    <td className={CELL}>
                      {transaction.counterpartyName ?? transaction.rawDescription}
                      {transaction.paymentReference && (
                        <div className="text-xs text-muted">{transaction.paymentReference}</div>
                      )}
                    </td>
                    <td className={`${CELL} font-mono text-xs`}>
                      {transaction.bankReference ?? '—'}
                    </td>
                    <td className={`${CELL} text-right tabular-nums`}>
                      {money(transaction.amountMinor)}
                    </td>
                    <td className={CELL}>
                      <ConfirmActionButton
                        label="Delete"
                        ariaLabel={`Delete ${transaction.bankReference ?? fmt.date(transaction.bookingDate)}`}
                        confirmMessage="Delete this Transaction? Do it only for a bank error: the rest of the Import stays."
                        action={deleteImportedTransactionAction.bind(null, transaction.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </NavTransition>
  );
}
