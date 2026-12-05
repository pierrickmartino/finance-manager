'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useId, type ReactNode } from 'react';
import { logoutAction } from '@/app/login/actions';
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { SIDEBAR_ICON_BUTTON_CLASS } from './bar-styles';
import { Icon } from './icon';
import { FOOTER_LINKS, NAV_GROUPS, isActive, type NavLink } from './navigation';

const LINK_BASE = 'flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm transition-colors';
const LINK_ACTIVE = 'bg-accent-tint font-medium text-accent-ink';
const LINK_IDLE = 'text-ink-soft hover:bg-sunken hover:text-ink';
const ICON = 'h-4 w-4 shrink-0';
const GROUP_LABEL = 'px-3 pb-1 text-xs font-medium text-muted';

/**
 * The brand's mark: an ink tile with an F over a rule, both in the page's colour. Monochrome: the
 * accent marks selection, focus and a chart's point, never decoration (ADR-0028).
 */
function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink pb-0.5 font-display text-lg text-paper shadow-sm after:absolute after:right-2 after:bottom-1.5 after:left-2 after:h-0.5 after:rounded-full after:bg-paper"
    >
      F
    </span>
  );
}

export function Brand({ isCompact = false }: { isCompact?: boolean }) {
  return (
    <Link
      href="/"
      aria-label={isCompact ? 'Finance Manager' : undefined}
      className="flex items-center gap-2.5"
    >
      <BrandMark />
      {!isCompact && <span className="font-display text-xl tracking-tight">Finance Manager</span>}
    </Link>
  );
}

interface SidebarProps {
  /** The notifications bell, at the foot beside History and Settings; the drawer has none. */
  bell?: ReactNode;
  /** Icons only, each page named by its tooltip and accessible name. */
  isCollapsed?: boolean;
  /** Shows the collapse control, which calls this. */
  onToggleCollapse?: () => void;
  /** Called after a link is followed, so the drawer closes itself. */
  onNavigate?: () => void;
}

/**
 * Brand, every page in its group, then at the foot the quick actions and a row of icons: the
 * bell, History, Settings and sign out (docs/design-system.md, "The app shell"). The sidebar
 * from `lg`, and the drawer's content below it.
 */
export function Sidebar({ bell, isCollapsed = false, onToggleCollapse, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  // The sidebar and the drawer may both be in the page: their group labels' ids must differ.
  const idPrefix = useId();

  const pageLink = (link: NavLink, className: string, isIconOnly: boolean) => {
    const active = isActive(pathname, link.href);
    return (
      <Link
        href={link.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        aria-label={isIconOnly ? link.label : undefined}
        title={isIconOnly ? link.label : undefined}
        className={`${className} ${active ? LINK_ACTIVE : LINK_IDLE}`}
      >
        <Icon name={link.icon} className={ICON} />
        {!isIconOnly && link.label}
      </Link>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className={`flex h-16 shrink-0 items-center ${isCollapsed ? 'justify-center' : 'px-4'}`}>
        <Brand isCompact={isCollapsed} />
      </div>

      <nav aria-label="Main" className="flex-1 overflow-x-hidden overflow-y-auto px-3 pb-3">
        {NAV_GROUPS.map((group) => {
          const labelId = `${idPrefix}-${group.label.toLowerCase()}`;
          return (
            <div key={group.label} className="mt-4 first:mt-1">
              {isCollapsed ? (
                <hr className="mx-2 mb-2 border-rule" />
              ) : (
                <p id={labelId} className={GROUP_LABEL}>
                  {group.label}
                </p>
              )}
              <ul
                aria-labelledby={isCollapsed ? undefined : labelId}
                aria-label={isCollapsed ? group.label : undefined}
                className="flex flex-col gap-0.5"
              >
                {group.links.map((link) => (
                  <li key={link.href}>
                    {pageLink(
                      link,
                      `${LINK_BASE} ${isCollapsed ? 'justify-center px-0' : ''}`,
                      isCollapsed,
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="flex shrink-0 flex-col gap-2 border-t border-rule p-3">
        <QuickActions isCollapsed={isCollapsed} onNavigate={onNavigate} />
        <div className={`flex items-center gap-1 ${isCollapsed ? 'flex-col' : ''}`}>
          {bell}
          {FOOTER_LINKS.map((link) => (
            <Fragment key={link.href}>{pageLink(link, SIDEBAR_ICON_BUTTON_CLASS, true)}</Fragment>
          ))}
          <form action={logoutAction}>
            <button
              type="submit"
              aria-label="Sign out"
              title="Sign out"
              className={`${SIDEBAR_ICON_BUTTON_CLASS} ${LINK_IDLE}`}
            >
              <Icon name="signOut" className={ICON} />
            </button>
          </form>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`${SIDEBAR_ICON_BUTTON_CLASS} ${LINK_IDLE} ${isCollapsed ? '' : 'ml-auto'}`}
            >
              <Icon name={isCollapsed ? 'expand' : 'collapse'} className={ICON} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Review unclassified, the app's main action, and Import statement (the Account to import into
 * is picked on Accounts): full-width buttons, or icon buttons when collapsed.
 */
function QuickActions({
  isCollapsed,
  onNavigate,
}: {
  isCollapsed: boolean;
  onNavigate?: () => void;
}) {
  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center gap-1">
        <Link
          href="/unclassified"
          onClick={onNavigate}
          aria-label="Review unclassified"
          title="Review unclassified"
          className={`${SIDEBAR_ICON_BUTTON_CLASS} bg-ink text-paper hover:bg-ink-hover`}
        >
          <Icon name="inbox" className={ICON} />
        </Link>
        <Link
          href="/accounts"
          onClick={onNavigate}
          aria-label="Import statement"
          title="Import statement"
          className={`${SIDEBAR_ICON_BUTTON_CLASS} text-ink ring-1 ring-rule-strong hover:bg-sunken`}
        >
          <Icon name="import" className={ICON} />
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Link
        href="/unclassified"
        onClick={onNavigate}
        className={`${PRIMARY_BUTTON_CLASS} text-center`}
      >
        Review unclassified
      </Link>
      <Link
        href="/accounts"
        onClick={onNavigate}
        className={`${SECONDARY_BUTTON_CLASS} text-center`}
      >
        Import statement
      </Link>
    </div>
  );
}
