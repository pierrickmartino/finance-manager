'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { minWidthQuery } from '@/lib/breakpoints';
import { createSharedSubscription } from '@/lib/shared-subscription';
import { BAR_ICON_BUTTON_CLASS } from './bar-styles';
import { Icon } from './icon';
import { MobileDrawer } from './mobile-drawer';
import { NotificationsBell } from './notifications-bell';
import { Sidebar } from './sidebar';
import type { ServedAttentionItems } from './use-attention-items';

/** Tailwind's `lg`: the sidebar shows from here up; below it, the bar and its drawer. */
const DESKTOP_QUERY = minWidthQuery('lg');

const desktopChanges = createSharedSubscription((onChange) => {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
});

/** Whether the sidebar shows; `null` while server-rendering and hydrating. */
function useIsDesktop(): boolean | null {
  return useSyncExternalStore(
    desktopChanges.subscribe,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => null,
  );
}

/** Below `lg`: the menu button, the brand and the bell. */
function PhoneBar({ onOpenMenu, bell }: { onOpenMenu: () => void; bell: ReactNode }) {
  return (
    <header className="flex h-12 items-center gap-2 px-3 text-on-ramp md:px-5 lg:hidden">
      <button
        type="button"
        aria-label="Open menu"
        onClick={onOpenMenu}
        className={`touch-target ${BAR_ICON_BUTTON_CLASS}`}
      >
        <Icon name="menu" />
      </button>
      <Link href="/" className="touch-target flex items-center gap-1.5 font-display text-base">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" />
        Finance Manager
      </Link>
      <div className="ml-auto">{bell}</div>
    </header>
  );
}

interface AppShellProps {
  /** Signed out (login, setup), only the page renders: no sidebar, bar or drawer. */
  showNavigation: boolean;
  /** The Attention items for the notifications bell, streamed in by the layout. */
  attentionItems?: ServedAttentionItems;
  children: ReactNode;
}

/**
 * The page layout, full width and dense: from `lg` a sidebar on the left holds every page in its
 * group, with the bell, History, Settings and sign out at its foot, and
 * collapses to icons; the page's content takes the rest. Below `lg` a slim bar carries the menu
 * button, the brand and the bell, and the drawer holds the sidebar's content.
 *
 * The bell is mounted once, where it shows: in both places only while hydrating, when the width
 * isn't known yet (CSS shows one), so its button works as soon as the page does.
 *
 * `children` keeps the same position in the tree whether or not the navigation shows, so a page
 * whose action signs the user in (first-run setup shows its recovery codes afterwards) is not
 * remounted, and loses no state, when the navigation appears.
 */
export function AppShell({ showNavigation, attentionItems, children }: AppShellProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const isDesktop = useIsDesktop();

  const hasBell = showNavigation && attentionItems !== undefined;
  const sidebarBell = hasBell && isDesktop !== false && (
    <NotificationsBell items={attentionItems} placement="above" />
  );
  const barBell = hasBell && isDesktop !== true && <NotificationsBell items={attentionItems} />;

  // Nothing clips the page: a menu that drops past the end of a page must still be reachable,
  // and sticky columns must stick.
  const main = showNavigation
    ? 'min-w-0 flex-1 px-4 pt-3 pb-6 md:px-6'
    : 'mx-auto w-full max-w-5xl px-4 py-8 md:px-6';

  return (
    <div className="relative min-h-screen lg:flex">
      {/* First in the tab order: past the navigation to the page, for keyboard and screen readers. */}
      {showNavigation && (
        <a
          href="#main"
          className="sr-only rounded-md bg-ink px-3 py-2 text-sm font-medium text-paper focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          Skip to content
        </a>
      )}
      {showNavigation && (
        <aside
          aria-label="Sidebar"
          // Its own view-transition group, held still above the page while a page slides
          // (`app-sidebar` in globals.css).
          style={{ viewTransitionName: 'app-sidebar' }}
          className={`sticky top-0 z-30 hidden h-screen shrink-0 border-r border-rule lg:block ${isCollapsed ? 'w-16' : 'w-60'}`}
        >
          <Sidebar
            bell={sidebarBell}
            isCollapsed={isCollapsed}
            onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
          />
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {showNavigation && <PhoneBar onOpenMenu={() => setIsMenuOpen(true)} bell={barBell} />}
        <main id="main" tabIndex={-1} className={`${main} outline-none`}>
          {children}
        </main>
      </div>

      {showNavigation && isMenuOpen && <MobileDrawer onClose={() => setIsMenuOpen(false)} />}
    </div>
  );
}
