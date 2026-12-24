'use client';

import { amountClass } from '@/app/transactions/transaction-display';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { SearchItem } from '@/lib/search/items';
import { transactionCountLabel } from '@/lib/text';
import type { TransactionHit } from '@/server/services/search';
import { Icon, type IconName } from './icon';
import type { SearchEntry } from './search-entries';
import { useItemPreview } from './use-search';

interface SearchPreviewProps {
  /** The highlighted page, item or action. */
  entry: SearchEntry | undefined;
  /** The highlighted Transaction. */
  hit: TransactionHit | undefined;
  items: readonly SearchItem[];
}

/** What the highlighted result holds, so it can be told apart before it is opened. */
export function SearchPreview({ entry, hit, items }: SearchPreviewProps) {
  const fmt = useFormatter();
  if (hit) {
    return (
      <>
        <PreviewHeader icon="transactions" name={hit.name} detail={hit.detail} />
        <p
          className={`mt-3 font-display text-2xl tracking-tight tabular-nums ${amountClass(hit.amountMinor)}`}
        >
          {fmt.amount(hit.amountMinor, { currency: hit.currency })}
        </p>
        <p className="text-sm text-muted">Booked {fmt.date(hit.bookingDate)}</p>
      </>
    );
  }
  if (!entry) return null;
  return (
    <>
      <PreviewHeader icon={entry.icon} name={entry.name} detail={entry.detail} />
      {entry.item?.kind === 'bank' && (
        <BankAccounts
          accounts={items.filter(
            (item) => item.kind === 'account' && item.parentId === entry.item?.id,
          )}
        />
      )}
      {entry.item && <ItemTransactions item={entry.item} />}
    </>
  );
}

interface PreviewHeaderProps {
  icon: IconName;
  name: string;
  detail: string | null;
}

function PreviewHeader({ icon, name, detail }: PreviewHeaderProps) {
  return (
    <>
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Icon name={icon} className="size-3.5 shrink-0" />
        {detail}
      </p>
      <p className={`mt-1 break-words ${SECTION_TITLE_CLASS}`}>{name}</p>
    </>
  );
}

function BankAccounts({ accounts }: { accounts: SearchItem[] }) {
  if (accounts.length === 0) return <p className="mt-3 text-sm text-muted">No Accounts</p>;
  return (
    <ul className="mt-3 divide-y divide-rule text-sm">
      {accounts.map((account) => (
        <li key={account.id} className="truncate py-1.5">
          {account.name}
        </li>
      ))}
    </ul>
  );
}

function ItemTransactions({ item }: { item: SearchItem }) {
  const fmt = useFormatter();
  const { data, isPending } = useItemPreview(item);
  // The rows of the item highlighted before are not this one's: nothing until they arrive.
  if (isPending || !data) return null;
  if (data.total === 0) return <p className="mt-3 text-sm text-muted">No Transactions</p>;
  // A Payee's rows would only repeat its name: their Category and Account say more.
  const labelOf = (hit: TransactionHit) => (item.kind === 'payee' ? hit.detail : hit.name);
  return (
    <>
      <p className={`mt-3 border-b border-rule pb-1 ${GROUP_LABEL_CLASS}`}>
        {transactionCountLabel(data.total)}, latest first
      </p>
      <ul className="divide-y divide-rule text-sm">
        {data.hits.map((hit) => (
          <li key={hit.id} className="py-1.5">
            <span className="flex justify-between gap-2">
              <span className="text-muted tabular-nums">{fmt.date(hit.bookingDate)}</span>
              <span className={`tabular-nums ${amountClass(hit.amountMinor)}`}>
                {fmt.amount(hit.amountMinor, { currency: hit.currency })}
              </span>
            </span>
            <span className="block truncate text-xs text-muted">{labelOf(hit)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
