'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { useModKeyLabel } from '@/components/mod-key';
import { FILTER_CHIP_CLASS, GROUP_LABEL_CLASS, KEY_HINT_CLASS } from '@/components/surface';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { BAR_ICON_BUTTON_CLASS } from '../bar-styles';
import { Icon } from '../icon';
import { MobileDrawer } from '../mobile-drawer';
import { NAV_GROUPS, isActive } from '../navigation';
import { NotificationsBell } from '../notifications-bell';
import { Brand } from '../sidebar';
import { BarTools } from './bar-tools';
import { ResultRow } from './result-row';
import {
  findEntries,
  groupEntries,
  KIND_LABEL,
  PAGE_ENTRIES,
  transactionsHref,
  transactionsOf,
  type EntryKind,
  type SearchEntry,
  type Trail,
} from './search-model';
import type { VariantProps } from './shell-prototype';
import { useSearchIndex, useSearchShortcut, useTrail } from './use-shell-search';

const PER_KIND = 5;
const PER_SCOPE = 12;

/**
 * PROTOTYPE, variant B "Address line". One bar across the whole window, over the sidebar. The trail
 * and the search are one control in its middle: at rest it says where you are, and typing in it
 * searches from there first, everywhere once the scope is dropped.
 */
export function VariantB({ index: served, attentionItems, children }: VariantProps) {
  const index = useSearchIndex(served);
  const trail = useTrail(index);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  return (
    <div className="relative min-h-screen">
      <header
        data-prototype-bar
        style={{ viewTransitionName: 'app-topbar' }}
        className="sticky top-0 z-40 grid h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-rule bg-paper px-3 lg:grid-cols-[1fr_minmax(0,44rem)_1fr]"
      >
        <div>
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setIsMenuOpen(true)}
            className={`touch-target lg:hidden ${BAR_ICON_BUTTON_CLASS}`}
          >
            <Icon name="menu" />
          </button>
          <div className="hidden lg:block">
            <Brand />
          </div>
        </div>
        <AddressLine key={usePathname()} index={index} trail={trail} />
        <div className="flex items-center justify-end gap-1">
          <NotificationsBell items={attentionItems} />
          <BarTools />
        </div>
      </header>
      <div className="lg:flex">
        <aside
          aria-label="Sidebar"
          style={{ viewTransitionName: 'app-sidebar' }}
          className="sticky top-12 hidden h-[calc(100dvh-3rem)] w-56 shrink-0 overflow-y-auto border-r border-rule lg:block"
        >
          <PageList />
        </aside>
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

function PageList() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mt-4 first:mt-0">
          <p className={`px-3 pb-1 ${GROUP_LABEL_CLASS}`}>{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.links.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm ${active ? 'bg-accent-tint font-medium text-accent-ink' : 'text-ink-soft hover:bg-sunken hover:text-ink'}`}
                  >
                    <Icon name={link.icon} className="h-4 w-4 shrink-0" />
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** What a page's own search covers, when the page is a list of items. */
const PAGE_SCOPE: Record<string, EntryKind[]> = {
  '/accounts': ['account'],
  '/transactions': ['transaction'],
  '/payees': ['payee'],
  '/categories': ['category', 'group'],
  '/tags': ['tag'],
  '/banks': ['bank'],
  '/rules': ['rule'],
  '/mortgages': ['mortgage'],
};

interface Scope {
  label: string;
  entries: SearchEntry[];
}

/** An open item searches its Transactions, a list page its items; other pages everything. */
function scopeOf(trail: Trail, index: SearchEntry[]): Scope | null {
  const open = trail.crumbs.at(-1)?.entry;
  const ofOpen = open ? transactionsOf(open, index) : [];
  if (open && ofOpen.length > 0) return { label: open.label, entries: ofOpen };
  const kinds = trail.page && PAGE_SCOPE[trail.page.href];
  if (!trail.page || !kinds) return null;
  return {
    label: trail.page.label,
    entries: index.filter((entry) => kinds.includes(entry.kind)),
  };
}

function AddressLine({ index, trail }: { index: SearchEntry[]; trail: Trail }) {
  const router = useRouter();
  const modKey = useModKeyLabel();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isScoped, setIsScoped] = useState(true);
  const [query, setQuery] = useState('');
  const open = useCallback(() => {
    setIsOpen(true);
    setIsScoped(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);
  useSearchShortcut(open);

  function close() {
    setIsOpen(false);
    setQuery('');
  }
  function pick(href: string) {
    close();
    router.push(href);
  }

  const scope = isScoped ? scopeOf(trail, index) : null;
  const everywhere = findEntries([...PAGE_ENTRIES, ...index], query);
  const isSearching = query.trim() !== '';
  const groups = scope
    ? groupEntries(findEntries(scope.entries, query), PER_SCOPE)
    : groupEntries(isSearching ? everywhere : PAGE_ENTRIES, isSearching ? PER_KIND : 20);

  if (!isOpen) {
    return (
      <div className="relative flex h-8.5 min-w-0 items-center rounded-md border border-rule-strong bg-surface text-sm hover:border-faint">
        {/* The whole line opens the search; the crumbs lie over it as links of their own. */}
        <button
          type="button"
          aria-label="Search from here"
          onClick={open}
          className="absolute inset-0 cursor-text rounded-md"
        />
        <nav aria-label="Breadcrumb" className="pointer-events-none relative min-w-0 px-1.5">
          <ol className="flex min-w-0 items-center">
            {trail.page && (
              <li className="shrink-0 pr-0.5 pl-1.5 text-muted">
                <Icon name={trail.page.icon} />
              </li>
            )}
            {trail.crumbs.map((crumb, at) => {
              const isLast = at === trail.crumbs.length - 1;
              return (
                <li
                  key={`${at}-${crumb.label}`}
                  className={`min-w-0 items-center ${isLast ? 'flex' : 'hidden shrink-0 sm:flex'}`}
                >
                  {at > 0 && <span className="hidden text-faint sm:inline">/</span>}
                  {crumb.href && !isLast ? (
                    <Link
                      href={crumb.href}
                      className="pointer-events-auto rounded-md px-1.5 py-0.5 text-ink-soft hover:bg-sunken hover:text-ink"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? 'page' : undefined}
                      className="truncate px-1.5 font-medium text-ink"
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
        <span className="pointer-events-none relative ml-auto flex shrink-0 items-center gap-2 pr-2 text-muted">
          <span className="hidden text-xs md:inline">Search from here</span>
          <Icon name="search" />
          <kbd aria-hidden="true" className={`hidden sm:block ${KEY_HINT_CLASS}`}>
            {modKey} K
          </kbd>
        </span>
      </div>
    );
  }

  return (
    <Command
      shouldFilter={false}
      label="Search"
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && close()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
        if (event.key === 'Backspace' && query === '') setIsScoped(false);
      }}
      data-framed-search
      className="relative h-auto overflow-visible"
    >
      <div className="flex h-8.5 items-center gap-2 rounded-t-md border border-accent-ink bg-surface px-2">
        <Icon name="search" className="size-4 shrink-0 text-muted" />
        {scope && (
          <button
            type="button"
            title="Search everywhere (Backspace)"
            onClick={() => {
              setIsScoped(false);
              inputRef.current?.focus();
            }}
            className={`max-w-[45%] shrink-0 ${FILTER_CHIP_CLASS}`}
          >
            <span className="truncate">in {scope.label}</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
        <CommandPrimitive.Input
          ref={inputRef}
          value={query}
          onValueChange={setQuery}
          placeholder={scope ? `Search ${scope.label}` : 'Search everything'}
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-hidden placeholder:text-muted"
        />
        <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
          esc
        </kbd>
      </div>
      <CommandList
        onMouseDown={(event) => event.preventDefault()}
        className="absolute inset-x-0 top-full max-h-[70dvh] rounded-b-lg border border-t-0 border-rule-strong bg-surface p-1 shadow-xl"
      >
        <CommandEmpty>
          Nothing in {scope?.label ?? 'the app'} matches “{query}”
        </CommandEmpty>
        {groups.map((group) => (
          <CommandGroup key={group.kind} heading={`${KIND_LABEL[group.kind]} · ${group.total}`}>
            {group.entries.map((entry) => (
              <ResultRow key={entry.id} entry={entry} onPick={pick} />
            ))}
          </CommandGroup>
        ))}
        {scope && isSearching && (
          <CommandGroup>
            <CommandItem value="widen" onSelect={() => setIsScoped(false)}>
              <Icon name="search" className="size-4 text-muted" />
              Search everywhere for “{query}”
              <span className="ml-auto text-xs text-muted tabular-nums">{everywhere.length}</span>
            </CommandItem>
          </CommandGroup>
        )}
        {!scope && isSearching && (
          <CommandGroup>
            <CommandItem value="all" onSelect={() => pick(transactionsHref(query))}>
              <Icon name="transactions" className="size-4 text-muted" />
              Open the Transactions list for “{query}”
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}
