'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import { SIDEBAR_ICON_BUTTON_CLASS } from '../bar-styles';
import { Icon } from '../icon';
import { FOOTER_LINKS, isActive } from '../navigation';

const IDLE = 'text-ink-soft hover:bg-sunken hover:text-ink';

/** PROTOTYPE: throwaway. History, Settings and sign out, moved from the sidebar's foot to the bar. */
export function BarTools() {
  const pathname = usePathname();
  return (
    <div className="hidden items-center gap-1 lg:flex">
      {FOOTER_LINKS.map((link) => {
        const active = isActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-label={link.label}
            title={link.label}
            aria-current={active ? 'page' : undefined}
            className={`${SIDEBAR_ICON_BUTTON_CLASS} ${active ? 'bg-accent-tint text-accent-ink' : IDLE}`}
          >
            <Icon name={link.icon} />
          </Link>
        );
      })}
      <form action={logoutAction}>
        <button
          type="submit"
          aria-label="Sign out"
          title="Sign out"
          className={`${SIDEBAR_ICON_BUTTON_CLASS} ${IDLE}`}
        >
          <Icon name="signOut" />
        </button>
      </form>
    </div>
  );
}
