'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { useModKeyLabel } from '@/components/mod-key';
import { INPUT_CLASS, KEY_HINT_CLASS, POPOVER_CLASS } from '@/components/surface';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Command as CommandPrimitive } from 'cmdk';
import { BAR_ICON_BUTTON_CLASS } from '../bar-styles';
import { Icon } from '../icon';
import { MobileDrawer } from '../mobile-drawer';
import { NotificationsBell } from '../notifications-bell';
import { Sidebar } from '../sidebar';
import { ResultRow } from './result-row';
import {
  findEntries,
  groupEntries,
  KIND_LABEL,
  PAGE_ENTRIES,
  transactionsHref,
  type SearchEntry,
  type Trail,
} from './search-model';
import type { VariantProps } from './shell-prototype';
import { useSearchIndex, useSearchShortcut, useTrail } from './use-shell-search';

const PER_KIND = 4;

/**
 * PROTOTYPE, variant A "Bar over the page". The sidebar stays whole; a bar over the content column
 * holds the trail on the left, a search field always open on the right, then the bell.
 */
export function VariantA({ index: served, attentionItems, children }: VariantProps) {
  const index = useSearchIndex(served);
  const trail = useTrail(index);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  return (
    <div className="relative min-h-screen lg:flex">
      <aside
        aria-label="Sidebar"
        style={{ viewTransitionName: 'app-sidebar' }}
        className={`sticky top-0 z-30 hidden h-screen shrink-0 border-r border-rule lg:block ${isCollapsed ? 'w-16' : 'w-60'}`}
      >
        <Sidebar isCollapsed={isCollapsed} onToggleCollapse={() => setIsCollapsed(!isCollapsed)} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-prototype-bar
          style={{ viewTransitionName: 'app-topbar' }}
          className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-rule bg-paper px-3 md:px-6"
        >
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setIsMenuOpen(true)}
            className={`touch-target lg:hidden ${BAR_ICON_BUTTON_CLASS}`}
          >
            <Icon name="menu" />
          </button>
          <Breadcrumbs trail={trail} />
          <SearchField index={index} />
          <NotificationsBell items={attentionItems} />
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 pt-3 pb-6 outline-none md:px-6"
        >
          {children}
        </main>
      </div>
      {isMenuOpen && <MobileDrawer onClose={() => setIsMenuOpen(false)} />}
    </div>
  );
}

function Breadcrumbs({ trail }: { trail: Trail }) {
  const last = trail.crumbs.length - 1;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {trail.group && <li className="hidden text-muted sm:block">{trail.group}</li>}
        {trail.crumbs.map((crumb, at) => (
          <li
            key={`${at}-${crumb.label}`}
            className={`flex min-w-0 items-center gap-1.5 ${at === last ? '' : 'hidden shrink-0 sm:flex'}`}
          >
            {(at > 0 || trail.group) && (
              <Icon name="expand" className="hidden size-3 shrink-0 text-faint sm:block" />
            )}
            {at === last || !crumb.href ? (
              <span
                aria-current={at === last ? 'page' : undefined}
                className={`truncate ${at === last ? 'font-medium text-ink' : 'text-ink-soft'}`}
              >
                {crumb.label}
              </span>
            ) : (
              <Link href={crumb.href} className="text-ink-soft hover:text-ink hover:underline">
                {crumb.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function SearchField({ index }: { index: SearchEntry[] }) {
  const router = useRouter();
  const modKey = useModKeyLabel();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const open = useCallback(() => {
    setIsOpen(true);
    // On a phone the field shows only once open.
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);
  useSearchShortcut(open);

  function close() {
    setIsOpen(false);
    setQuery('');
    inputRef.current?.blur();
  }
  function pick(href: string) {
    close();
    router.push(href);
  }

  const isSearching = query.trim() !== '';
  const groups = groupEntries(
    isSearching ? findEntries([...PAGE_ENTRIES, ...index], query) : PAGE_ENTRIES,
    isSearching ? PER_KIND : PAGE_ENTRIES.length,
  );
  return (
    <>
      <button
        type="button"
        aria-label="Search"
        onClick={open}
        className={`touch-target sm:hidden ${BAR_ICON_BUTTON_CLASS}`}
      >
        <Icon name="search" />
      </button>
      <Command
        shouldFilter={false}
        label="Search"
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setIsOpen(false)}
        onKeyDown={(event) => event.key === 'Escape' && close()}
        className={`h-auto overflow-visible bg-paper sm:relative sm:block sm:w-72 xl:w-96 ${isOpen ? 'absolute inset-x-3 top-1.5 z-10 w-auto sm:inset-auto' : 'hidden'}`}
      >
        <div className="relative">
          <Icon
            name="search"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
          />
          <CommandPrimitive.Input
            ref={inputRef}
            value={query}
            onValueChange={setQuery}
            onFocus={() => setIsOpen(true)}
            placeholder="Search everything"
            className={`w-full pr-14 pl-8 ${INPUT_CLASS}`}
          />
          <kbd
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 sm:block ${KEY_HINT_CLASS}`}
          >
            {modKey} K
          </kbd>
        </div>
        <CommandList
          onMouseDown={(event) => event.preventDefault()}
          className={`absolute top-10 right-0 left-0 max-h-[70dvh] sm:left-auto sm:w-[32rem] ${POPOVER_CLASS} ${isOpen ? '' : 'hidden'}`}
        >
          <CommandEmpty>Nothing named “{query}”</CommandEmpty>
          {groups.map((group) => (
            <CommandGroup
              key={group.kind}
              heading={`${KIND_LABEL[group.kind]}${isSearching && group.total > PER_KIND ? ` · ${PER_KIND} of ${group.total}` : ''}`}
            >
              {group.entries.map((entry) => (
                <ResultRow key={entry.id} entry={entry} onPick={pick} />
              ))}
            </CommandGroup>
          ))}
          {isSearching && (
            <CommandGroup>
              <CommandItem value="all" onSelect={() => pick(transactionsHref(query))}>
                <Icon name="search" className="size-4 text-muted" />
                Search all Transactions for “{query}”
              </CommandItem>
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </>
  );
}
