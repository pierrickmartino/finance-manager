'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { useModKeyLabel } from '@/components/mod-key';
import {
  FLOATING_CLASS,
  GROUP_LABEL_CLASS,
  KEY_HINT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Icon } from '../icon';
import { NAV_GROUPS, isActive } from '../navigation';
import { NotificationsBell } from '../notifications-bell';
import { Brand } from '../sidebar';
import { BarTools } from './bar-tools';
import { ResultRow } from './result-row';
import {
  ACTION_ENTRIES,
  findEntries,
  groupEntries,
  iconOf,
  KIND_LABEL,
  PAGE_ENTRIES,
  transactionsHref,
  transactionsOf,
  type Crumb,
  type SearchEntry,
  type Trail,
} from './search-model';
import type { VariantProps } from './shell-prototype';
import { useSearchIndex, useSearchShortcut, useTrail } from './use-shell-search';

const PER_KIND = 6;
const PREVIEW_ROWS = 7;
const CRUMB_BUTTON =
  'flex h-8 min-w-0 items-center gap-1.5 rounded-md px-2 text-sm hover:bg-sunken aria-expanded:bg-sunken';

/**
 * PROTOTYPE, variant C "The trail is the navigation". No sidebar: the page takes the whole width.
 * Each crumb opens a menu of what else could stand there (every page, then the item's siblings),
 * and the search is a two-pane palette that previews what it finds before you go.
 */
export function VariantC({ index: served, attentionItems, children }: VariantProps) {
  const index = useSearchIndex(served);
  const trail = useTrail(index);
  const modKey = useModKeyLabel();
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setIsPaletteOpen(true), []);
  useSearchShortcut(openPalette);
  return (
    <div className="relative min-h-screen">
      <header
        data-prototype-bar
        style={{ viewTransitionName: 'app-topbar' }}
        className="sticky top-0 z-40 flex h-12 items-center gap-1 border-b border-rule bg-paper px-3 md:px-6"
      >
        <Brand isCompact />
        <nav aria-label="Breadcrumb" className="ml-1 min-w-0 flex-1">
          <ol className="flex min-w-0 items-center">
            <li className="shrink-0">
              <PagesMenu trail={trail} />
            </li>
            {trail.crumbs.slice(1).map((crumb, at) => (
              <li key={`${at}-${crumb.label}`} className="flex min-w-0 items-center">
                <span aria-hidden="true" className="text-faint">
                  /
                </span>
                <SiblingMenu crumb={crumb} index={index} />
              </li>
            ))}
          </ol>
        </nav>
        <button
          type="button"
          onClick={openPalette}
          className={`${CRUMB_BUTTON} shrink-0 text-ink-soft hover:text-ink`}
        >
          <Icon name="search" />
          <span className="hidden sm:inline">Search</span>
          <kbd aria-hidden="true" className={`hidden sm:block ${KEY_HINT_CLASS}`}>
            {modKey} K
          </kbd>
        </button>
        <NotificationsBell items={attentionItems} />
        <BarTools />
      </header>
      <main id="main" tabIndex={-1} className="min-w-0 px-4 pt-3 pb-6 outline-none md:px-6">
        {children}
      </main>
      {isPaletteOpen && <Palette index={index} onClose={() => setIsPaletteOpen(false)} />}
    </div>
  );
}

/** The first crumb: the page, opening every page in its group. */
function PagesMenu({ trail }: { trail: Trail }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger className={`${CRUMB_BUTTON} font-medium`}>
        {trail.group && (
          <span className="hidden font-normal text-muted sm:inline">{trail.group}</span>
        )}
        {trail.page?.label ?? 'Pages'}
        <Icon name="chevronDown" className="size-3.5 shrink-0 text-muted" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Pages"
        className="grid w-[calc(100vw-2rem)] gap-4 p-4 sm:w-[38rem] sm:grid-cols-3"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className={`px-2 pb-1 ${GROUP_LABEL_CLASS}`}>{group.label}</p>
            <ul>
              {group.links.map((link) => {
                const active = isActive(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={() => setIsOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${active ? 'bg-accent-tint font-medium text-accent-ink' : 'text-ink-soft hover:bg-sunken hover:text-ink'}`}
                    >
                      <Icon name={link.icon} className="size-4 shrink-0" />
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** A deeper crumb: the open item, opening the items beside it. */
function SiblingMenu({ crumb, index }: { crumb: Crumb; index: SearchEntry[] }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const { entry } = crumb;
  if (!entry) return <span className="truncate px-2 text-sm">{crumb.label}</span>;
  const siblings = index.filter(
    (other) =>
      other.kind === entry.kind && (entry.kind !== 'category' || other.groupId === entry.groupId),
  );
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger className={`${CRUMB_BUTTON} font-medium`}>
        <span className="truncate">{crumb.label}</span>
        <Icon name="chevronDown" className="size-3.5 shrink-0 text-muted" />
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={KIND_LABEL[entry.kind]} className="w-80 p-0">
        <Command data-framed-search>
          <CommandInput placeholder={`Switch to… (${siblings.length})`} />
          <CommandList>
            <CommandEmpty>None by that name</CommandEmpty>
            <CommandGroup>
              {siblings.map((sibling) => (
                <CommandItem
                  key={sibling.id}
                  value={sibling.id}
                  keywords={[sibling.label, sibling.detail]}
                  onSelect={() => {
                    setIsOpen(false);
                    router.push(sibling.href);
                  }}
                >
                  <span className="truncate">{sibling.label}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted">
                    {sibling.kind === 'account' && sibling.detail}
                  </span>
                  {sibling.id === entry.id && (
                    <Icon name="check" className="size-4 text-accent-ink" />
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function Palette({ index, onClose }: { index: SearchEntry[]; onClose: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState('');
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function go(href: string) {
    onClose();
    router.push(href);
  }
  const isSearching = query.trim() !== '';
  const found = isSearching
    ? findEntries([...PAGE_ENTRIES, ...index, ...ACTION_ENTRIES], query)
    : [...index.filter((entry) => entry.kind === 'account'), ...PAGE_ENTRIES, ...ACTION_ENTRIES];
  const groups = groupEntries(found, isSearching ? PER_KIND : 20);
  const shown = groups.flatMap((group) => group.entries);
  const current = shown.find((entry) => `${entry.kind}:${entry.id}` === picked);
  return (
    <dialog
      data-framed-search
      ref={dialogRef}
      aria-label="Search"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className={`fixed inset-x-0 top-[10dvh] m-auto mt-0 h-[min(34rem,80dvh)] w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-lg p-0 text-ink shadow-2xl backdrop:bg-paper/60 ${FLOATING_CLASS}`}
    >
      <Command shouldFilter={false} label="Search" value={picked} onValueChange={setPicked}>
        <CommandInput
          autoFocus
          value={query}
          onValueChange={setQuery}
          placeholder="Search pages, items, Transactions, actions"
        />
        <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_20rem]">
          <CommandList className="max-h-none">
            <CommandEmpty>Nothing named “{query}”</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup key={group.kind} heading={`${KIND_LABEL[group.kind]} · ${group.total}`}>
                {group.entries.map((entry) => (
                  <ResultRow key={entry.id} entry={entry} onPick={go} />
                ))}
              </CommandGroup>
            ))}
            {isSearching && (
              <CommandGroup>
                <CommandItem value="all" onSelect={() => go(transactionsHref(query))}>
                  <Icon name="search" className="size-4 text-muted" />
                  Search all Transactions for “{query}”
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
          <aside
            aria-label="Preview"
            className="hidden min-h-0 overflow-y-auto border-l border-rule p-4 md:block"
          >
            {current && <Preview entry={current} index={index} />}
          </aside>
        </div>
      </Command>
    </dialog>
  );
}

/** What the highlighted result holds: a Transaction's facts, or an item's latest Transactions. */
function Preview({ entry, index }: { entry: SearchEntry; index: SearchEntry[] }) {
  const fmt = useFormatter();
  const rows = transactionsOf(entry, index);
  const isTransaction = entry.amountMinor !== undefined;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Icon name={iconOf(entry)} className="size-3.5" />
          {entry.detail}
        </p>
        <p className={`mt-1 ${SECTION_TITLE_CLASS}`}>{entry.label}</p>
      </div>
      {isTransaction && (
        <>
          <p className="font-display text-2xl tabular-nums">
            {fmt.amount(entry.amountMinor!, { currency: entry.currency })}
          </p>
          <p className="text-sm text-muted">Booked {fmt.date(entry.date!)}</p>
        </>
      )}
      {rows.length > 0 && (
        <div>
          <p className={`border-b border-rule pb-1 ${GROUP_LABEL_CLASS}`}>Latest Transactions</p>
          <ul className="divide-y divide-rule text-sm">
            {rows.slice(0, PREVIEW_ROWS).map((row) => (
              <li key={row.id} className="flex gap-2 py-1.5">
                <span className="text-muted tabular-nums">{fmt.date(row.date!)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {entry.kind === 'payee' ? '' : row.label}
                </span>
                <span className="tabular-nums">
                  {fmt.amount(row.amountMinor!, { currency: row.currency })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">
        <kbd className={KEY_HINT_CLASS}>↵</kbd> to open
      </p>
    </div>
  );
}
