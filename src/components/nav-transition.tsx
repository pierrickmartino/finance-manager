import { ViewTransition, type ReactElement, type ReactNode } from 'react';

/** The transition types a link between a list and its detail pages carries (ADR-0012). */
export const NAV_FORWARD = ['nav-forward'];
export const NAV_BACK = ['nav-back'];

/**
 * Wraps a list or detail page, so a link that carries `NAV_FORWARD` slides the page out to the
 * left and the deeper page in from the right, and `NAV_BACK` the other way (`.nav-forward` and
 * `.nav-back` in `globals.css`). Any other navigation, the browser's back and forward buttons
 * included, swaps the page instantly: the page never enters, leaves or updates without a type.
 * Goes first in the page, before any DOM element, or it never enters or leaves.
 */
export function NavTransition({ children }: { children: ReactNode }): ReactElement {
  return (
    <ViewTransition
      enter={{ 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'none' }}
      exit={{ 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'none' }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
