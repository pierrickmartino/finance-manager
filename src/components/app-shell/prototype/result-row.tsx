'use client';

import { amountClass } from '@/app/transactions/transaction-display';
import { useFormatter } from '@/components/formatter-provider';
import { CommandItem } from '@/components/ui/command';
import { Icon } from '../icon';
import { iconOf, type SearchEntry } from './search-model';

interface ResultRowProps {
  entry: SearchEntry;
  onPick: (href: string) => void;
}

/** PROTOTYPE: throwaway. One result: its kind's icon, its name, then what tells it apart. */
export function ResultRow({ entry, onPick }: ResultRowProps) {
  const fmt = useFormatter();
  return (
    <CommandItem value={`${entry.kind}:${entry.id}`} onSelect={() => onPick(entry.href)}>
      <Icon name={iconOf(entry)} className="size-4 text-muted" />
      <span className="truncate">{entry.label}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted">{entry.detail}</span>
      {entry.amountMinor !== undefined && (
        <>
          <span className="text-xs whitespace-nowrap text-muted tabular-nums">
            {fmt.date(entry.date!)}
          </span>
          <span className={`whitespace-nowrap tabular-nums ${amountClass(entry.amountMinor)}`}>
            {fmt.amount(entry.amountMinor, { currency: entry.currency })}
          </span>
        </>
      )}
    </CommandItem>
  );
}
