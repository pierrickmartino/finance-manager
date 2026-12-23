'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { amountClass } from '@/app/transactions/transaction-display';
import { useFormatter } from '@/components/formatter-provider';
import { SEARCH_DIALOG_CLASS } from '@/components/surface';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { useBackdropClose } from '@/components/use-backdrop-close';
import { findNamed } from '@/lib/search/find';
import type { TransactionHit } from '@/server/services/search';
import { PANEL_COMMAND_CLASS } from './bar-styles';
import { Icon } from './icon';
import {
  ACTION_ENTRIES,
  groupEntries,
  itemEntry,
  PAGE_ENTRIES,
  type SearchEntry,
} from './search-entries';
import { SearchPreview } from './search-preview';
import type { ServedSearchItems } from './stream-search-items';
import { useServedItems, useTransactionSearch } from './use-search';

/** How many of each kind show while searching. */
const PER_KIND = 5;

interface SearchPaletteProps {
  served: ServedSearchItems;
  onClose: () => void;
}

const transactionKey = (hit: TransactionHit): string => `transaction:${hit.id}`;

/**
 * The search over everything (ADR-0055), a dialog over the page: names match in the browser as
 * they are typed, Transactions are asked for. Enter opens the highlighted result; beside the list,
 * from `md`, what that result holds. With nothing typed: the pages, the Accounts, the actions.
 */
export function SearchPalette({ served, onClose }: SearchPaletteProps) {
  const items = useServedItems(served);
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState('');
  const transactions = useTransactionSearch(query);
  useEffect(() => {
    dialogRef.current?.showModal();
    // Said outright: left to itself, the dialog focuses the panel around the box.
    inputRef.current?.focus();
  }, []);

  const isSearching = query.trim() !== '';
  const entries = items.map(itemEntry);
  const groups = isSearching
    ? groupEntries(findNamed([...PAGE_ENTRIES, ...entries, ...ACTION_ENTRIES], query), PER_KIND)
    : groupEntries(
        [
          ...entries.filter(({ item }) => item?.kind === 'account' && !item.isArchived),
          ...PAGE_ENTRIES,
          ...ACTION_ENTRIES,
        ],
        Infinity,
      );
  const hits = transactions.data?.hits ?? [];
  const isEmpty =
    isSearching && groups.length === 0 && hits.length === 0 && !transactions.isPending;

  /** Closed by the browser first, which gives the focus back to what opened it. */
  const close = () => dialogRef.current?.close();
  const go = (href: string) => {
    close();
    router.push(href);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search"
      onClose={onClose}
      {...useBackdropClose(close)}
      className={SEARCH_DIALOG_CLASS}
    >
      <Command
        shouldFilter={false}
        label="Search everything"
        className={PANEL_COMMAND_CLASS}
        value={highlighted}
        onValueChange={setHighlighted}
      >
        <CommandInput
          ref={inputRef}
          value={query}
          onValueChange={setQuery}
          aria-label="Search everything"
          placeholder="Search pages, items, Transactions, amounts"
        />
        <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_20rem]">
          <CommandList className="max-h-none">
            {groups.map((group) => (
              <CommandGroup key={group.heading} heading={headingOf(group.heading, group)}>
                {group.entries.map((entry) => (
                  <EntryRow key={entry.key} entry={entry} onPick={go} />
                ))}
              </CommandGroup>
            ))}
            {hits.length > 0 && transactions.data && (
              <CommandGroup
                heading={headingOf('Transactions', {
                  entries: hits,
                  total: transactions.data.total,
                })}
              >
                {hits.map((hit) => (
                  <TransactionRow key={hit.id} hit={hit} onPick={go} />
                ))}
                <CommandItem
                  value="all-transactions"
                  // The hits shown meanwhile, and this link, are still the last query\'s.
                  disabled={transactions.isPending}
                  onSelect={() => go(transactions.data!.allHref)}
                >
                  <Icon name="search" className="size-4 text-muted" />
                  See them in the Transactions list
                </CommandItem>
              </CommandGroup>
            )}
            <p role="status" className="px-3 py-2 text-sm text-muted empty:hidden">
              {isEmpty && !transactions.isFailed && `Nothing matches “${query.trim()}”`}
              {transactions.isFailed && 'The Transactions could not be searched. Try again.'}
            </p>
          </CommandList>
          <aside
            aria-label="Preview"
            className="hidden min-h-0 overflow-y-auto border-l border-rule p-4 md:block"
          >
            <SearchPreview
              entry={groups
                .flatMap((group) => group.entries)
                .find((entry) => entry.key === highlighted)}
              hit={hits.find((hit) => transactionKey(hit) === highlighted)}
              items={items}
            />
          </aside>
        </div>
      </Command>
    </dialog>
  );
}

/** "Payees", or "Payees · 5 of 23" when some are left out. */
function headingOf(heading: string, group: { entries: readonly unknown[]; total: number }): string {
  const { entries, total } = group;
  return total > entries.length ? `${heading} · ${entries.length} of ${total}` : heading;
}

interface RowProps {
  onPick: (href: string) => void;
}

function EntryRow({ entry, onPick }: RowProps & { entry: SearchEntry }) {
  return (
    <CommandItem value={entry.key} onSelect={() => onPick(entry.href)}>
      <Icon name={entry.icon} className="size-4 text-muted" />
      <span className="truncate">{entry.name}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted">{entry.detail}</span>
    </CommandItem>
  );
}

function TransactionRow({ hit, onPick }: RowProps & { hit: TransactionHit }) {
  const fmt = useFormatter();
  return (
    <CommandItem value={transactionKey(hit)} onSelect={() => onPick(`/transactions/${hit.id}`)}>
      <Icon name="transactions" className="size-4 text-muted" />
      <span className="truncate">{hit.name}</span>
      <span className="hidden min-w-0 flex-1 truncate text-xs text-muted sm:inline">
        {hit.detail}
      </span>
      <span className="ml-auto text-xs whitespace-nowrap text-muted tabular-nums">
        {fmt.date(hit.bookingDate)}
      </span>
      <span className={`whitespace-nowrap tabular-nums ${amountClass(hit.amountMinor)}`}>
        {fmt.amount(hit.amountMinor, { currency: hit.currency })}
      </span>
    </CommandItem>
  );
}
