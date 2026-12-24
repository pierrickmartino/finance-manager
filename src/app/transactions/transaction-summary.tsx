import { ROW_LINK_IN_GROUP_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import type { TransactionListItem } from '@/server/services/transactions';
import { bankText, CategoryLabel, rowDescription, transactionName } from './transaction-display';

interface TransactionMetaProps {
  transaction: TransactionListItem;
  /** The booking date, said first on a phone only, where the list has no column for it. */
  date?: string;
  isAccountShown?: boolean;
}

/** The quiet line under a Transaction's name: its Category, the bank's text, its Account, Tags. */
export function TransactionMeta({
  transaction,
  date,
  isAccountShown = true,
}: TransactionMetaProps) {
  const description = rowDescription(transaction);
  return (
    <span className="block truncate text-xs font-normal text-muted">
      {date && <span className="tabular-nums sm:hidden">{date} · </span>}
      <CategoryLabel transaction={transaction} />
      {description && <span data-testid="row-description"> · {description}</span>}
      {isAccountShown && ` · ${transaction.accountName}`}
      {transaction.tags.map((tag) => (
        <span key={tag.id} className="ml-1.5">
          #{tag.name}
        </span>
      ))}
    </span>
  );
}

/**
 * A Transaction as every list of them names it: its Payee (or the bank's text made readable) over
 * its TransactionMeta. What a row's link holds; the row wears `group`, so its name is underlined
 * on hover.
 */
export function TransactionSummary({
  transaction,
  fmt,
  hasDate = false,
}: {
  transaction: TransactionListItem;
  fmt: Formatter;
  /** Whether a phone reads the date here: where the row has no date of its own there. */
  hasDate?: boolean;
}) {
  const name = transactionName(transaction);
  const original = transaction.payee ? null : bankText(transaction);
  return (
    <>
      <span
        title={original && original !== name ? original : undefined}
        className={`block truncate font-medium ${ROW_LINK_IN_GROUP_CLASS}`}
      >
        {name}
      </span>
      <TransactionMeta
        transaction={transaction}
        date={hasDate ? fmt.date(transaction.bookingDate) : undefined}
      />
    </>
  );
}
