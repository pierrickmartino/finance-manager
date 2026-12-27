import Link from 'next/link';
import type { ComponentProps } from 'react';
import { Icon } from './app-shell/icon';
import { GO_LINK_CLASS } from './surface';
import { GuardedLink } from './unsaved-changes';

type LinkProps = ComponentProps<typeof Link>;

/**
 * A link alone on its line, going deeper: "All 12 Transactions", its arrow drawn after it. It asks
 * before leaving unsaved edits.
 */
export function GoLink({ className = '', children, ...props }: LinkProps) {
  return (
    <GuardedLink className={`${GO_LINK_CLASS} ${className}`} {...props}>
      {children}
      <Icon name="arrowRight" className="size-4 shrink-0 text-muted" />
    </GuardedLink>
  );
}

interface BackLinkProps extends Omit<LinkProps, 'children' | 'aria-label'> {
  /** Where it returns to, by name: "Analytics". Said as "Back to Analytics". */
  place: string;
}

/** The way back to a page as it stood, where the trail can't return there: above the title. */
export function BackLink({ place, className = '', ...props }: BackLinkProps) {
  return (
    <Link aria-label={`Back to ${place}`} className={`${GO_LINK_CLASS} ${className}`} {...props}>
      <Icon name="arrowLeft" className="size-4 shrink-0 text-muted" />
      {place}
    </Link>
  );
}
