'use client';

import { GuardedLink } from '@/components/unsaved-changes';
import { usePathname } from 'next/navigation';
import { BAR_ICON_BUTTON_CLASS } from './bar-styles';
import { BrandMark } from './brand-mark';
import { Breadcrumbs } from './breadcrumbs';
import { Icon } from './icon';
import { SignOutForm } from './sign-out-form';
import { FOOTER_LINKS, isActive } from './navigation';
import { NotificationsBell } from './notifications-bell';
import { SearchButton } from './search-button';
import type { ServedSearchItems } from './stream-search-items';
import type { ServedAttentionItems } from './use-attention-items';

interface AppBarProps {
  attentionItems: ServedAttentionItems;
  searchItems: ServedSearchItems;
}

/**
 * The bar over every page (docs/design-system/pages.md, "The app shell"): the brand, the trail, then the
 * search, the bell, History, Settings and sign out. It works before the items' names arrive: until
 * then the trail names the page only, and the search finds pages, actions and Transactions.
 */
export function AppBar({ attentionItems, searchItems }: AppBarProps) {
  return (
    <header
      // Its own view-transition group, held still above a sliding page (`app-bar` in globals.css).
      // That makes it a backdrop root, so a popover inside it can't blur the page: it is opaque.
      style={{ viewTransitionName: 'app-bar' }}
      className="sticky top-0 z-30 flex h-(--bar-height) items-center gap-1 border-b border-rule bg-paper px-4 [--float-opacity:100%] md:px-6"
    >
      <BrandMark />
      <Breadcrumbs served={searchItems} />
      <SearchButton served={searchItems} />
      <NotificationsBell items={attentionItems} />
      <BarLinks />
    </header>
  );
}

/** History, Settings and sign out; on a phone they are in the Pages menu instead. */
function BarLinks() {
  const pathname = usePathname();
  return (
    <div className="hidden items-center gap-1 sm:flex">
      {FOOTER_LINKS.map((link) => {
        const isCurrent = isActive(pathname, link.href);
        return (
          <GuardedLink
            key={link.href}
            href={link.href}
            aria-label={link.label}
            title={link.label}
            aria-current={isCurrent ? 'page' : undefined}
            className={BAR_ICON_BUTTON_CLASS[isCurrent ? 'on' : 'off']}
          >
            <Icon name={link.icon} />
          </GuardedLink>
        );
      })}
      <SignOutForm>
        <button
          type="submit"
          aria-label="Sign out"
          title="Sign out"
          className={BAR_ICON_BUTTON_CLASS.off}
        >
          <Icon name="signOut" />
        </button>
      </SignOutForm>
    </div>
  );
}
