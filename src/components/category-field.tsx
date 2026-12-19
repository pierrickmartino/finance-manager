'use client';

import { useId, useState } from 'react';
import { Icon } from '@/components/app-shell/icon';
import { filterCategoryGroups } from '@/components/bulk-edit/dock-options';
import { INPUT_CLASS } from '@/components/surface';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { CategoryGroup } from '@/server/services/categories';

interface CategoryFieldProps {
  /** The button's id, which the field's label names. */
  id: string;
  /** The name the Category's id submits under; blank for Unclassified. */
  name: string;
  groups: CategoryGroup[];
  defaultValue: string;
  /** Shown in place of a Category while the field is off (a split Transaction's "Split (2)"). */
  disabledLabel: string | null;
  /** After a pick, with the picked Category's id. */
  onPick: (categoryId: string) => void;
}

/** The option that takes the Category off; no Category's id looks like it. */
const UNCLASSIFIED = 'unclassified';

/**
 * A Category as a form field, shadcn/ui's Combobox (Popover + Command): the button shows the
 * Category and opens a searchable list under it, grouped by Category group, Unclassified first.
 * Typing narrows the list (as the Bulk edit dock's picker does), the arrow keys walk it, Enter
 * takes the highlighted option (the first match until the keys move) and Escape closes it, back
 * to the button.
 */
export function CategoryField({
  id,
  name,
  groups,
  defaultValue,
  disabledLabel,
  onPick,
}: CategoryFieldProps) {
  const [value, setValue] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listId = useId();
  // The list is drawn in the field: a modal `<dialog>` (the Transaction drawer) makes the rest inert.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const current = groups.flatMap((group) => group.categories).find((c) => c.id === value);
  const matches = filterCategoryGroups(groups, query);

  const openChange = (open: boolean): void => {
    setIsOpen(open);
    setQuery('');
  };
  const pick = (categoryId: string): void => {
    setValue(categoryId);
    openChange(false);
    onPick(categoryId);
  };

  return (
    <div ref={setContainer}>
      {/* A disabled field is not submitted, so saving leaves a split Transaction's alone. */}
      <input type="hidden" name={name} value={value} disabled={disabledLabel !== null} />
      <Popover open={isOpen} onOpenChange={openChange}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            disabled={disabledLabel !== null}
            className={cn(
              INPUT_CLASS,
              'flex w-full items-center justify-between gap-2 text-left font-normal',
            )}
          >
            <span className={cn('truncate', !current && 'text-ink-soft')}>
              {disabledLabel ?? current?.name ?? 'Unclassified'}
            </span>
            <Icon name="chevronDown" className="size-4 shrink-0 text-muted" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          id={listId}
          container={container}
          align="start"
          aria-label="Choose a Category"
          className="w-(--radix-popover-trigger-width) min-w-64 p-1"
          onEscapeKeyDown={(event) => {
            // Closes the list only: the drawer's own Escape (its dialog's cancel) must not run.
            event.preventDefault();
            openChange(false);
          }}
        >
          <Command shouldFilter={false}>
            <CommandInput
              aria-label="Find a Category"
              placeholder="Find a Category"
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
              <CommandEmpty>No Category matches.</CommandEmpty>
              {query === '' && (
                <CommandGroup>
                  <CommandItem value={UNCLASSIFIED} onSelect={() => pick('')}>
                    <span className="truncate text-ink-soft">Unclassified</span>
                  </CommandItem>
                </CommandGroup>
              )}
              {matches.map((group) => (
                <CommandGroup key={group.id} heading={group.name}>
                  {group.categories.map((category) => (
                    <CommandItem
                      key={category.id}
                      value={category.id}
                      onSelect={() => pick(category.id)}
                    >
                      <span className="truncate">{category.name}</span>
                      {category.id === value && (
                        <Icon name="check" className="ml-auto size-4 text-accent-ink" />
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
