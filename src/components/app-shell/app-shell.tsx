import type { ReactNode } from 'react';
import { AppBar } from './app-bar';
import type { ServedSearchItems } from './stream-search-items';
import type { ServedAttentionItems } from './use-attention-items';

interface AppShellProps {
  /** What the bar needs, streamed in by the layout; null signed out (login, setup): no bar. */
  bar: { attentionItems: ServedAttentionItems; searchItems: ServedSearchItems } | null;
  children: ReactNode;
}

/**
 * The page layout, full width and dense (ADR-0055): one bar over the page, which holds the whole
 * navigation, and the page's content under it.
 *
 * `children` keeps the same position in the tree whether or not the bar shows, so a page whose
 * action signs the user in (first-run setup shows its recovery codes afterwards) is not
 * remounted, and loses no state, when the navigation appears.
 */
export function AppShell({ bar, children }: AppShellProps) {
  // Nothing clips the page: a menu that drops past the end of a page must still be reachable,
  // and sticky columns must stick.
  const main = bar
    ? 'min-w-0 flex-1 px-4 pt-3 pb-6 md:px-6'
    : 'mx-auto w-full max-w-5xl px-4 py-8 md:px-6';
  return (
    <div className="relative flex min-h-screen flex-col">
      {/* First in the tab order: past the navigation to the page, for keyboard and screen readers. */}
      {bar && (
        <a
          href="#main"
          className="sr-only rounded-md bg-ink px-3 py-2 text-sm font-medium text-paper focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          Skip to content
        </a>
      )}
      {bar && <AppBar {...bar} />}
      <main id="main" tabIndex={-1} className={`${main} outline-none`}>
        {children}
      </main>
    </div>
  );
}
