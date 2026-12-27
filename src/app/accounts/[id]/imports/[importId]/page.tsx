import { TransactionAmount } from '@/components/transaction-amount';
import {
  DATA_DATE_CLASS,
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DataTable,
} from '@/components/data-table';
import { TEXT_LINK_CLASS } from '@/components/surface';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import { getAccount } from '@/server/services/accounts';
import { NotFoundError } from '@/server/services/errors';
import { getImport, listImportTransactions } from '@/server/services/imports';
import { deleteImportedTransactionAction, undoImportAction } from '../../../../imports/actions';
import { ConfirmActionButton } from '../../../../imports/confirm-action-button';
import { NavTransition } from '@/components/nav-transition';

export async function generateMetadata({ params }: ImportPageProps): Promise<Metadata> {
  const { importId } = await params;
  return namedMetadata(async () => {
    const found = await getImport(await getServiceContext(), importId);
    return importTitle(found.fileName);
  });
}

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

const importTitle = (fileName: string): string => `Import ${fileName}`;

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
  const historyHref = `/history?entityType=import&entityId=${encodeURIComponent(found.id)}`;

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <PageHeader
          title={importTitle(found.fileName)}
          context={
            <>
              <p>
                Imported on {fmt.date(found.importedAt)} · {found.addedCount} added ·{' '}
                {found.linkedCount > 0 && <>{found.linkedCount} linked · </>}
                {found.duplicateCount} skipped
                {found.undoneAt && <> · Undone on {fmt.date(found.undoneAt)}</>}
              </p>
              <Link href={historyHref} className={`touch-target ${TEXT_LINK_CLASS}`}>
                History of this Import
              </Link>
            </>
          }
          secondary={
            !found.undoneAt && (
              <ConfirmActionButton
                label="Undo import"
                look="secondary"
                confirmMessage={undoQuestion(transactions.length, found.linkedCount)}
                action={undoImportAction.bind(null, found.id)}
              />
            )
          }
        />

        <DataTable
          label="Transactions"
          empty={
            found.undoneAt ? 'This Import was undone.' : 'No Transactions left from this Import.'
          }
          head={
            <>
              <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
              <th className={DATA_HEAD_CLASS}>Counterparty</th>
              <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Reference</th>
              <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
              <th className={DATA_HEAD_CLASS}>
                <span className="sr-only">Actions</span>
              </th>
            </>
          }
        >
          {transactions.map((transaction) => (
            <tr key={transaction.id}>
              <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>
                {fmt.date(transaction.bookingDate)}
              </td>
              <td className={`${DATA_CELL_CLASS} break-words`}>
                {transaction.counterpartyName ?? transaction.rawDescription}
                {transaction.paymentReference && (
                  <div className="text-xs text-muted">{transaction.paymentReference}</div>
                )}
                <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                  {fmt.date(transaction.bookingDate)}
                </div>
              </td>
              <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS} font-mono text-xs`}>
                {transaction.bankReference ?? '—'}
              </td>
              <td className={`${DATA_NUMBER_CLASS} font-medium`}>
                <TransactionAmount
                  minor={transaction.amountMinor}
                  currency={account.currency}
                  fmt={fmt}
                />
              </td>
              <td className="w-0 py-1 pr-3 align-middle">
                <ConfirmActionButton
                  label="Delete"
                  look="row"
                  ariaLabel={`Delete ${transaction.bankReference ?? fmt.date(transaction.bookingDate)}`}
                  confirmMessage="Delete this Transaction? Do it only for a bank error: the rest of the Import stays."
                  action={deleteImportedTransactionAction.bind(null, transaction.id)}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      </section>
    </NavTransition>
  );
}
