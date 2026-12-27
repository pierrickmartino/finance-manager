'use client';

import { useGuardedPush } from '@/components/unsaved-changes';
import { useState, type ReactNode } from 'react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { findNamed } from '@/lib/search/find';
import { itemHref, type SearchItem } from '@/lib/search/items';
import { PANEL_COMMAND_CLASS } from './bar-styles';
import { siblingsOf } from './breadcrumb-trail';
import { Icon } from './icon';
import { itemEntry, kindPlural } from './search-entries';

interface SiblingMenuProps {
  item: SearchItem;
  items: readonly SearchItem[];
  /** The menu's trigger: the item's own crumb, or the arrow beside it. */
  children: ReactNode;
}

/** The items beside an open one (the other Accounts), to go across without going up first. */
export function SiblingMenu({ item, items, children }: SiblingMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={16}
        aria-label={kindPlural(item.kind)}
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
      >
        <SiblingList item={item} items={items} onPick={() => setIsOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

interface SiblingListProps extends Omit<SiblingMenuProps, 'children'> {
  onPick: () => void;
}

/** Mounts on each opening, so the box starts empty and the open item highlighted. */
function SiblingList({ item, items, onPick }: SiblingListProps) {
  const push = useGuardedPush();
  const [query, setQuery] = useState('');
  const siblings = siblingsOf(item, items);
  const label = `Filter ${kindPlural(item.kind)}`;
  return (
    <Command
      shouldFilter={false}
      label={label}
      defaultValue={item.id}
      className={PANEL_COMMAND_CLASS}
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        aria-label={label}
        placeholder={`${siblings.length} ${kindPlural(item.kind)}`}
      />
      <CommandList>
        <CommandEmpty>None by that name</CommandEmpty>
        <CommandGroup>
          {findNamed(siblings, query).map((sibling) => (
            <CommandItem
              key={sibling.id}
              value={sibling.id}
              onSelect={() => {
                onPick();
                push(itemHref(sibling));
              }}
            >
              <span className="max-w-[70%] shrink-0 truncate">{sibling.name}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted">
                {sibling.detail && itemEntry(sibling).detail}
              </span>
              {sibling.id === item.id && <Icon name="check" className="size-4 text-accent-ink" />}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
