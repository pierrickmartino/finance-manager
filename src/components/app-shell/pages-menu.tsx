'use client';

import { GuardedLink } from '@/components/unsaved-changes';
import { usePathname } from 'next/navigation';
import { useId, useState, type ReactNode } from 'react';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MENU_LINK_CLASS } from './bar-styles';
import { Icon } from './icon';
import { SignOutForm } from './sign-out-form';
import { FOOTER_LINKS, NAV_GROUPS, isActive, type NavLink } from './navigation';

interface PagesMenuProps {
  /** The menu's trigger: the page's own crumb, or the arrow beside it. */
  children: ReactNode;
}

/**
 * Every page in its navigation group, opened from the trail's first crumb. On a phone, where the
 * bar has no room for them, History, Settings and sign out close it.
 */
export function PagesMenu({ children }: PagesMenuProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const idPrefix = useId();

  const pageLink = (link: NavLink) => {
    const isCurrent = isActive(pathname, link.href);
    return (
      <li key={link.href}>
        <GuardedLink
          href={link.href}
          onClick={() => setIsOpen(false)}
          aria-current={isCurrent ? 'page' : undefined}
          className={MENU_LINK_CLASS[isCurrent ? 'on' : 'off']}
        >
          <Icon name={link.icon} className="size-4 shrink-0" />
          {link.label}
        </GuardedLink>
      </li>
    );
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={16}
        aria-label="Pages"
        className="max-h-(--radix-popover-content-available-height) w-[calc(100vw-2rem)] overflow-y-auto p-3 sm:w-[40rem]"
      >
        <nav aria-label="Main" className="grid gap-4 sm:grid-cols-3">
          {NAV_GROUPS.map((group) => {
            const labelId = `${idPrefix}-${group.label}`;
            return (
              <div key={group.label}>
                <p id={labelId} className={`px-2 pb-1 ${GROUP_LABEL_CLASS}`}>
                  {group.label}
                </p>
                <ul aria-labelledby={labelId}>{group.links.map(pageLink)}</ul>
              </div>
            );
          })}
        </nav>
        <div className="mt-3 border-t border-rule pt-3 sm:hidden">
          <ul>{FOOTER_LINKS.map(pageLink)}</ul>
          <SignOutForm>
            <button type="submit" className={MENU_LINK_CLASS.off}>
              <Icon name="signOut" className="size-4 shrink-0" />
              Sign out
            </button>
          </SignOutForm>
        </div>
      </PopoverContent>
    </Popover>
  );
}
