'use client';

import { useId, useState, type Ref } from 'react';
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
  /** The name the Category's id submits under; blank for Unclassified. Leave it out for a field
   * a form reads from its state (a Split line). */
  name?: string;
  /** The field's name for assistive technology, when no label names it (a Split line's). */
  ariaLabel?: string;
  /** What the field shows while no Category is chosen. */
  emptyLabel?: string;
  /** Offers "Unclassified", taking the Category off; a Split line must have one. */
  canClear?: boolean;
  /** Focuses the field once it is drawn (a Bulk edit panel's picker). */
  autoFocus?: boolean;
  /** The field's button, to focus it again. */
  ref?: Ref<HTMLButtonElement>;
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
  ariaLabel,
  emptyLabel = 'Unclassified',
  canClear = true,
  autoFocus,
  ref,
}: CategoryFieldProps) {
  const [value, setValue] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listId = useId();
  // The list is drawn in the field: a modal `<dialog>` (the Transaction drawer) makes the rest inert.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const current = groups.flatMap((group) => group.categories).find((c) => c.id === value);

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
      {name !== undefined && (
        <input type="hidden" name={name} value={value} disabled={disabledLabel !== null} />
      )}
      <Popover open={isOpen} onOpenChange={openChange}>
        <PopoverTrigger asChild>
          <button
            ref={ref}
            id={id}
            autoFocus={autoFocus}
            type="button"
            role="combobox"
            aria-label={ariaLabel}
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            disabled={disabledLabel !== null}
            className={cn(
              INPUT_CLASS,
              'touch-target flex w-full items-center justify-between gap-2 text-left font-normal',
            )}
          >
            <span className={cn('truncate', !current && 'text-ink-soft')}>
              {disabledLabel ?? current?.name ?? emptyLabel}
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
          <CategoryList
            groups={groups}
            chosenId={value}
            canClear={canClear}
            query={query}
            onQueryChange={setQuery}
            onPick={pick}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

interface CategoryListProps {
  groups: CategoryGroup[];
  /** The Category ticked as chosen; none for a picker that applies at once. */
  chosenId?: string;
  /** Offers "Unclassified" first, which picks `''`. */
  canClear: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onPick: (categoryId: string) => void;
  /** Focuses the search box once drawn (a picker opened on purpose). */
  autoFocus?: boolean;
}

/**
 * The Category list of shadcn's Combobox (a Command): a search box over the Categories grouped
 * under their Category group, narrowing as you type, walked with the arrow keys, Enter taking the
 * highlighted one. The Category field's list, and the Bulk edit dock's picker.
 */
export function CategoryList({
  groups,
  chosenId,
  canClear,
  query,
  onQueryChange,
  onPick,
  autoFocus,
}: CategoryListProps) {
  const matches = filterCategoryGroups(groups, query);
  return (
    <Command shouldFilter={false} label="Find a Category">
      <CommandInput
        aria-label="Find a Category"
        placeholder="Find a Category"
        value={query}
        onValueChange={onQueryChange}
        autoFocus={autoFocus}
      />
      <CommandList>
        <CommandEmpty>No Category matches.</CommandEmpty>
        {canClear && query === '' && (
          <CommandGroup>
            <CommandItem value={UNCLASSIFIED} onSelect={() => onPick('')}>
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
                onSelect={() => onPick(category.id)}
              >
                <span className="truncate">{category.name}</span>
                {category.id === chosenId && (
                  <Icon name="check" className="ml-auto size-4 text-accent-ink" />
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}
