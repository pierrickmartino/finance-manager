'use client';

/**
 * PROTOTYPE, throwaway, not for main: three left-sidebar redesigns of the app shell's navigation,
 * switched with `?variant=A|B|C` (or the floating bar's arrows, or ← →) on any signed-in page.
 * Without `?variant=` (or with `current`) the shell is today's top bar. Off in production builds.
 *
 * A  Full sidebar: every page in its group, always visible; quick actions on top; collapses to
 *    an icon rail.
 * B  Rail + section panel: an icon rail of the four groups, a second panel listing the chosen
 *    group's pages, and a slim page header with the breadcrumb, bell and quick actions.
 * C  Floating glass sidebar: a "Jump to" search over every page, Pinned pages (pin/unpin, in
 *    memory), the groups as accordions, the main action as a card at the foot.
 *
 * Below `lg` every variant falls back to a slim bar with the menu button and today's drawer.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { logoutAction } from '@/app/login/actions';
import { GLASS_CLASS } from '@/components/surface';
import { BAR_ICON_BUTTON_CLASS } from './bar-styles';
import { Icon, type IconName } from './icon';
import { NAV_GROUPS, PRIMARY_LINKS, isActive, type NavGroup, type NavLink } from './navigation';
import { Brand } from './sidebar';

export const SIDEBAR_VARIANTS = [
  { key: 'current', name: 'Today: top bar' },
  { key: 'A', name: 'Full sidebar' },
  { key: 'B', name: 'Rail + section panel' },
  { key: 'C', name: 'Floating sidebar, search & pins' },
] as const;

export interface PrototypeShellProps {
  variant: string;
  pathname: string;
  bell: ReactNode;
  onOpenMenu: () => void;
  children: ReactNode;
}

// The bell's popover hangs right-aligned under it; in a left sidebar it must open rightwards.
const BELL_OPENS_RIGHT = 'sm:[&_[role=dialog]]:right-auto sm:[&_[role=dialog]]:left-0';
const BELL_OPENS_UP =
  'sm:[&_[role=dialog]]:top-auto sm:[&_[role=dialog]]:bottom-10 sm:[&_[role=dialog]]:right-auto sm:[&_[role=dialog]]:left-0';

const LINK_BASE = 'flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm transition-colors';
const LINK_ACTIVE = 'bg-accent-tint font-medium text-accent-ink';
const LINK_IDLE = 'text-ink-soft hover:bg-sunken hover:text-ink';
const MAIN = 'min-w-0 flex-1 px-4 pt-3 pb-6 md:px-6';

/** Which group holds the current page (falls back to the first). */
function groupOf(pathname: string): NavGroup {
  return (
    NAV_GROUPS.find((group) => group.links.some((link) => isActive(pathname, link.href))) ??
    NAV_GROUPS[0]!
  );
}

function SignOutButton({ className, children }: { className: string; children?: ReactNode }) {
  return (
    <form action={logoutAction}>
      <button type="submit" aria-label="Sign out" className={className}>
        <Icon name="signOut" className="h-4 w-4 shrink-0" />
        {children}
      </button>
    </form>
  );
}

/** Below `lg`: menu button, brand, bell. The drawer is today's. */
function MobileBar({ bell, onOpenMenu }: { bell: ReactNode; onOpenMenu: () => void }) {
  return (
    <header className="flex h-12 items-center gap-2 px-3 text-on-ramp lg:hidden">
      <button
        type="button"
        aria-label="Open menu"
        onClick={onOpenMenu}
        className={BAR_ICON_BUTTON_CLASS}
      >
        <Icon name="menu" />
      </button>
      <Link href="/" className="font-display text-base">
        Finance Manager
      </Link>
      <div className="ml-auto">{bell}</div>
    </header>
  );
}

// Variant A: full sidebar -------------------------------------------------------------------

function FullSidebar({ pathname, bell, onOpenMenu, children }: PrototypeShellProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div className="min-h-screen lg:flex">
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-rule bg-paper/40 lg:flex ${isCollapsed ? 'w-16' : 'w-60'}`}
      >
        <div className="flex h-16 items-center justify-between px-3">
          {isCollapsed ? (
            <Link
              href="/"
              aria-label="Finance Manager"
              className="mx-auto grid h-8 w-8 place-items-center rounded-lg bg-ink font-display text-lg text-paper"
            >
              F
            </Link>
          ) : (
            <Brand />
          )}
        </div>

        {!isCollapsed && (
          <div className="flex flex-col gap-1.5 px-3 pb-3">
            <Link
              href="/unclassified"
              className="rounded-md bg-ink px-3 py-1.5 text-center text-sm font-medium text-paper hover:bg-ink-hover"
            >
              Review unclassified
            </Link>
            <Link
              href="/accounts"
              className="rounded-md px-3 py-1.5 text-center text-sm text-ink ring-1 ring-rule-strong hover:bg-sunken"
            >
              Import statement
            </Link>
          </div>
        )}

        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-3">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mt-4 first:mt-1">
              {isCollapsed ? (
                <hr className="mx-2 mb-2 border-rule" />
              ) : (
                <p className="px-3 pb-1 text-xs font-medium text-muted">{group.label}</p>
              )}
              <ul className="flex flex-col gap-0.5">
                {group.links.map((link) => {
                  const active = isActive(pathname, link.href);
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        title={isCollapsed ? link.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`${LINK_BASE} ${active ? LINK_ACTIVE : LINK_IDLE} ${isCollapsed ? 'justify-center px-0' : ''}`}
                      >
                        <Icon name={link.icon} className="h-4 w-4 shrink-0" />
                        {!isCollapsed && link.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div
          className={`flex items-center gap-1 border-t border-rule p-3 ${isCollapsed ? 'flex-col' : ''}`}
        >
          <SignOutButton className={BAR_ICON_BUTTON_CLASS} />
          <div className={BELL_OPENS_UP}>{bell}</div>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`${BAR_ICON_BUTTON_CLASS} ${isCollapsed ? '' : 'ml-auto'}`}
          >
            {isCollapsed ? '»' : '«'}
          </button>
        </div>
      </aside>

      <MobileBar bell={bell} onOpenMenu={onOpenMenu} />
      <main className={MAIN}>{children}</main>
    </div>
  );
}

// Variant B: rail + section panel -----------------------------------------------------------

const GROUP_ICONS: Record<string, IconName> = {
  Overview: 'analytics',
  Money: 'accounts',
  Organize: 'categories',
  System: 'settings',
};

function RailAndPanel({ pathname, bell, onOpenMenu, children }: PrototypeShellProps) {
  const current = groupOf(pathname);
  // The panel shows the group picked on the rail; it follows the page until one is picked.
  const [picked, setPicked] = useState<string | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const shown = NAV_GROUPS.find((group) => group.label === picked) ?? current;
  const currentLink = current.links.find((link) => isActive(pathname, link.href));

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen shrink-0 lg:flex">
        <div className="flex w-14 flex-col items-center gap-1 border-r border-rule bg-paper/60 py-3">
          <Link
            href="/"
            aria-label="Finance Manager"
            className="mb-3 grid h-8 w-8 place-items-center rounded-lg bg-ink font-display text-lg text-paper"
          >
            F
          </Link>
          {NAV_GROUPS.map((group) => {
            const isShown = isPanelOpen && group.label === shown.label;
            const isCurrent = group.label === current.label;
            return (
              <button
                key={group.label}
                type="button"
                title={group.label}
                aria-pressed={isShown}
                onClick={() => {
                  if (isShown) setIsPanelOpen(false);
                  else {
                    setPicked(group.label);
                    setIsPanelOpen(true);
                  }
                }}
                className={`relative grid h-10 w-10 place-items-center rounded-lg transition-colors ${isShown ? 'bg-accent-tint text-accent-ink' : 'text-ink-soft hover:bg-sunken hover:text-ink'}`}
              >
                {isCurrent && (
                  <span className="absolute top-2 -left-2 h-6 w-1 rounded-r bg-accent" />
                )}
                <Icon name={GROUP_ICONS[group.label] ?? 'menu'} className="h-5 w-5" />
              </button>
            );
          })}
          <div className="mt-auto">
            <SignOutButton className={BAR_ICON_BUTTON_CLASS} />
          </div>
        </div>

        {isPanelOpen && (
          <div className="flex w-52 flex-col border-r border-rule bg-surface/40 px-2 py-3">
            <p className="px-3 pt-1 pb-3 font-display text-lg">{shown.label}</p>
            <ul className="flex flex-col gap-0.5">
              {shown.links.map((link) => {
                const active = isActive(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? 'page' : undefined}
                      className={`${LINK_BASE} ${active ? LINK_ACTIVE : LINK_IDLE}`}
                    >
                      <Icon name={link.icon} className="h-4 w-4 shrink-0" />
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </aside>

      <div className="min-w-0 flex-1">
        <MobileBar bell={bell} onOpenMenu={onOpenMenu} />
        <header className="hidden h-12 items-center gap-2 border-b border-rule px-6 lg:flex">
          <span className="text-sm text-muted">{current.label}</span>
          {currentLink && (
            <>
              <span className="text-faint">/</span>
              <span className="text-sm text-ink">{currentLink.label}</span>
            </>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            {bell}
            <Link
              href="/accounts"
              className="rounded-md px-2.5 py-1 text-[13px] text-ink ring-1 ring-rule-strong hover:bg-sunken"
            >
              Import statement
            </Link>
            <Link
              href="/unclassified"
              className="rounded-md bg-ink px-2.5 py-1 text-[13px] font-medium text-paper hover:bg-ink-hover"
            >
              Review unclassified
            </Link>
          </div>
        </header>
        <main className={MAIN}>{children}</main>
      </div>
    </div>
  );
}

// Variant C: floating sidebar with search and pins ------------------------------------------

const ALL_LINKS = NAV_GROUPS.flatMap((group) => group.links);

function NavItem({
  link,
  pathname,
  isPinned,
  onTogglePin,
}: {
  link: NavLink;
  pathname: string;
  isPinned: boolean;
  onTogglePin: () => void;
}) {
  const active = isActive(pathname, link.href);
  return (
    <li className="group relative">
      <Link
        href={link.href}
        aria-current={active ? 'page' : undefined}
        className={`${LINK_BASE} pr-8 ${active ? LINK_ACTIVE : LINK_IDLE}`}
      >
        <Icon name={link.icon} className="h-4 w-4 shrink-0" />
        <span className="truncate">{link.label}</span>
      </Link>
      <button
        type="button"
        onClick={onTogglePin}
        aria-label={isPinned ? `Unpin ${link.label}` : `Pin ${link.label}`}
        className={`absolute top-1/2 right-1.5 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md hover:bg-ink/10 ${isPinned ? 'text-accent-ink' : 'text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}
      >
        <Icon name="pin" className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

function FloatingSidebar({ pathname, bell, onOpenMenu, children }: PrototypeShellProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [pinned, setPinned] = useState<string[]>(PRIMARY_LINKS.map((link) => link.href));
  const current = groupOf(pathname);

  const togglePin = (href: string) =>
    setPinned(pinned.includes(href) ? pinned.filter((h) => h !== href) : [...pinned, href]);
  const matches = query.trim()
    ? ALL_LINKS.filter((link) => link.label.toLowerCase().includes(query.trim().toLowerCase()))
    : null;
  const pinnedLinks = pinned.flatMap((href) => ALL_LINKS.filter((link) => link.href === href));
  const item = (link: NavLink) => (
    <NavItem
      key={link.href}
      link={link}
      pathname={pathname}
      isPinned={pinned.includes(link.href)}
      onTogglePin={() => togglePin(link.href)}
    />
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 p-3 lg:block">
        <div className={`flex h-full flex-col rounded-2xl ${GLASS_CLASS} shadow-xl`}>
          <div className="flex items-center justify-between px-4 pt-4 pb-3">
            <Link
              href="/"
              className="flex items-center gap-2 font-display text-base whitespace-nowrap"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-paper">
                F
              </span>
              Finance Manager
            </Link>
            <div className={BELL_OPENS_RIGHT}>{bell}</div>
          </div>

          <form
            className="px-3"
            onSubmit={(event) => {
              event.preventDefault();
              const first = matches?.[0];
              if (first) {
                router.push(first.href);
                setQuery('');
              }
            }}
          >
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Jump to…"
              aria-label="Jump to a page"
              className="w-full rounded-lg border border-rule bg-sunken px-3 py-1.5 text-sm text-ink placeholder:text-faint"
            />
          </form>

          <nav aria-label="Main" className="mt-3 flex-1 overflow-y-auto px-3 pb-3">
            {matches ? (
              <ul className="flex flex-col gap-0.5">
                {matches.length === 0 ? (
                  <li className="px-3 py-1.5 text-sm text-muted">No page matches</li>
                ) : (
                  matches.map(item)
                )}
              </ul>
            ) : (
              <>
                <p className="px-3 pb-1 text-xs font-medium text-muted">Pinned</p>
                <ul className="flex flex-col gap-0.5">
                  {pinnedLinks.length === 0 ? (
                    <li className="px-3 py-1.5 text-xs text-muted">Hover a page to pin it</li>
                  ) : (
                    pinnedLinks.map(item)
                  )}
                </ul>
                <p className="mt-5 px-3 pb-1 text-xs font-medium text-muted">All pages</p>
                {NAV_GROUPS.map((group) => (
                  <details
                    key={group.label}
                    open={group.label === current.label}
                    className="group/details"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-1.5 text-sm text-ink-soft hover:bg-sunken hover:text-ink">
                      {group.label}
                      <span className="text-xs text-muted group-open/details:rotate-90">›</span>
                    </summary>
                    <ul className="mt-0.5 ml-3 flex flex-col gap-0.5 border-l border-rule pl-1">
                      {group.links.map(item)}
                    </ul>
                  </details>
                ))}
              </>
            )}
          </nav>

          <div className="m-3 rounded-xl bg-accent-tint p-3">
            <p className="text-xs text-ink-soft">Next step</p>
            <Link
              href="/unclassified"
              className="mt-2 block rounded-md bg-ink px-3 py-1.5 text-center text-sm font-medium text-paper hover:bg-ink-hover"
            >
              Review unclassified
            </Link>
            <div className="mt-2 flex items-center justify-between">
              <Link href="/accounts" className="text-xs text-accent-ink hover:underline">
                Import statement
              </Link>
              <SignOutButton className="flex items-center gap-1.5 text-xs text-ink-soft hover:text-ink">
                Sign out
              </SignOutButton>
            </div>
          </div>
        </div>
      </aside>

      <MobileBar bell={bell} onOpenMenu={onOpenMenu} />
      <main className={`${MAIN} lg:pl-3`}>{children}</main>
    </div>
  );
}

/** The variant's whole shell around the page, or null for today's top bar. */
export function PrototypeShell(props: PrototypeShellProps) {
  if (props.variant === 'A') return <FullSidebar {...props} />;
  if (props.variant === 'B') return <RailAndPanel {...props} />;
  if (props.variant === 'C') return <FloatingSidebar {...props} />;
  return null;
}
