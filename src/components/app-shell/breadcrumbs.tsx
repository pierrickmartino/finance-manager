'use client';

import { GuardedLink } from '@/components/unsaved-changes';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, use, type ComponentProps } from 'react';
import { NAV_BACK } from '@/components/nav-transition';
import type { SearchItem } from '@/lib/search/items';
import { BAR_BUTTON_CLASS } from './bar-styles';
import { trailOf, type Crumb, type Trail } from './breadcrumb-trail';
import { Icon } from './icon';
import type { NavLink } from './navigation';
import { PagesMenu } from './pages-menu';
import { SiblingMenu } from './sibling-menu';
import type { ServedSearchItems } from './stream-search-items';

/** The pages whose detail pages slide (`NavTransition`): going up from one slides back. */
const SLIDING_PAGES: readonly string[] = ['/accounts', '/mortgages'];

/**
 * Where the reader stands, and the app's navigation (ADR-0055). Each crumb has a menu of what
 * else could stand there: every page for the first, an item's siblings for the next. The last
 * crumb is its menu's button; one before it leads back up, with its menu on an arrow beside it.
 */
export function Breadcrumbs({ served }: { served: ServedSearchItems }) {
  const trail = useTrail(NO_ITEMS);
  const page = trail?.page;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center">
        <li className="flex shrink-0 items-center">
          {page && trail.hasOpen && <CrumbLink href={page.href} label={page.label} page={page} />}
          <PagesMenu>
            {trail?.hasOpen ? (
              <MenuArrow aria-label="Switch page" />
            ) : (
              <CrumbButton
                aria-label={`${[trail?.group, page?.label ?? 'Pages'].filter(Boolean).join(' ')}, switch page`}
                aria-current={page ? 'page' : undefined}
                group={trail?.group}
                label={page?.label ?? 'Pages'}
              />
            )}
          </PagesMenu>
        </li>
        {/* Only what is open waits for the items' names: the page's crumb and its menu never do. */}
        {trail?.hasOpen && (
          <Suspense>
            <OpenCrumbs served={served} />
          </Suspense>
        )}
      </ol>
    </nav>
  );
}

const NO_ITEMS: readonly SearchItem[] = [];

function useTrail(items: readonly SearchItem[]): Trail | null {
  return trailOf(usePathname(), new URLSearchParams(useSearchParams()), items);
}

/** What is open under the page. */
function OpenCrumbs({ served }: { served: ServedSearchItems }) {
  const items = use(served);
  const trail = useTrail(items);
  if (!trail) return null;
  const { page, crumbs } = trail;
  return crumbs.map((crumb, at) => (
    <li key={`${at}-${crumb.label}`} className="flex min-w-0 items-center">
      <span aria-hidden="true" className="text-faint">
        /
      </span>
      <CrumbStep crumb={crumb} items={items} isLast={at === crumbs.length - 1} page={page} />
    </li>
  ));
}

interface CrumbStepProps {
  crumb: Crumb;
  items: readonly SearchItem[];
  isLast: boolean;
  page: NavLink;
}

function CrumbStep({ crumb, items, isLast, page }: CrumbStepProps) {
  const { label, href, item } = crumb;
  if (isLast) {
    if (!item) {
      return (
        <span aria-current="page" className="truncate px-2 text-sm font-medium">
          {label}
        </span>
      );
    }
    return (
      <SiblingMenu item={item} items={items}>
        <CrumbButton aria-label={`${label}, switch to another`} aria-current="page" label={label} />
      </SiblingMenu>
    );
  }
  return (
    <>
      {href ? (
        <CrumbLink href={href} label={label} page={page} />
      ) : (
        <span className="truncate px-2 text-sm text-ink-soft">{label}</span>
      )}
      {item && (
        <SiblingMenu item={item} items={items}>
          <MenuArrow aria-label={`Switch from ${label} to another`} />
        </SiblingMenu>
      )}
    </>
  );
}

interface CrumbLinkProps {
  href: string;
  label: string;
  /** The page the trail starts from. */
  page: NavLink;
}

/** A crumb before the last. Leaving a detail page for the one above it slides back. */
function CrumbLink({ href, label, page }: CrumbLinkProps) {
  const isLeaving = href.split('?')[0] !== usePathname();
  const isSliding = isLeaving && SLIDING_PAGES.includes(page.href);
  return (
    <GuardedLink
      href={href}
      transitionTypes={isSliding ? NAV_BACK : undefined}
      className={`${BAR_BUTTON_CLASS} pr-1 text-ink-soft hover:text-ink`}
    >
      <span className="truncate">{label}</span>
    </GuardedLink>
  );
}

interface CrumbButtonProps extends ComponentProps<'button'> {
  /** The page's navigation group, said before it where there is room. */
  group?: string | null;
  label: string;
}

/** The last crumb: the whole of it opens its menu. */
function CrumbButton({ group, label, ...props }: CrumbButtonProps) {
  return (
    <button type="button" className={BAR_BUTTON_CLASS} {...props}>
      {group && <span className="hidden text-muted sm:inline">{group}</span>}{' '}
      <span className="truncate font-medium">{label}</span>
      <Icon name="chevronDown" className="size-3.5 shrink-0 text-muted" />
    </button>
  );
}

function MenuArrow(props: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className="grid h-8 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken hover:text-ink aria-expanded:bg-sunken pointer-coarse:h-11 pointer-coarse:w-8"
      {...props}
    >
      <Icon name="chevronDown" className="size-3.5" />
    </button>
  );
}
