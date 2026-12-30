'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './app-shell/icon';
import { EDIT_BUTTON_ATTRIBUTE } from './edit-button';
import { FLOATING_CLASS } from './surface';

/** Where Radix draws a floating layer (a Select's list) outside the menu, in a portal. */
const FLOATING_LAYER_SELECTOR = '[data-radix-popper-content-wrapper]';

/**
 * True for the submit button of the form the menu sits in ("More filters" and Search). Closing the
 * menu as it is pressed can shorten the page, which then moves the button from under the pointer
 * before the click lands; the submit leaves the page anyway.
 */
function isSubmitOf(target: Element, menu: HTMLElement): boolean {
  const button = target.closest?.<HTMLButtonElement>('button[type="submit"]');
  return button?.form?.contains(menu) ?? false;
}

interface MenuProps {
  /** What the toggle shows: words, drawn with a chevron after them, or a symbol named by `label`. */
  trigger: ReactNode;
  /** The toggle's accessible name, when `trigger` is only a symbol. */
  label?: string;
  triggerClassName: string;
  /**
   * On a phone (below `sm`), whether the panel spans its nearest positioned ancestor instead of
   * hanging from the toggle's right edge, which runs off the screen when the toggle sits at the
   * left (the Transactions toolbar's "More filters").
   */
  shouldSpanContainerOnPhone?: boolean;
  /** Whether it opens with the page, e.g. to show an error in a form inside it. */
  isInitiallyOpen?: boolean;
  children: ReactNode;
}

/**
 * A disclosure that drops a panel under its toggle. It closes on a click outside it or on
 * Escape, which leaves focus on the toggle, and as an Edit button in it opens its drawer; it stays open after a form inside it is submitted,
 * so its error shows there.
 */
export function Menu({
  trigger,
  label,
  triggerClassName,
  shouldSpanContainerOnPhone = false,
  isInitiallyOpen = false,
  children,
}: MenuProps) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function close(event: Event) {
      const details = ref.current;
      // A floating layer opened from inside the menu (a Select's list, in a portal) handles its
      // own Esc and clicks: closing it leaves the menu open.
      if (!details?.open || event.defaultPrevented) return;
      const target = event.target as Element;
      const isEscape = event instanceof KeyboardEvent && event.key === 'Escape';
      const isOutside =
        event.type === 'pointerdown' &&
        !details.contains(target) &&
        !target.closest?.(FLOATING_LAYER_SELECTOR) &&
        !isSubmitOf(target, details);
      if (!isEscape && !isOutside) return;
      // Escape from inside the panel hands focus back to the toggle rather than to the page.
      const hadFocus = details.contains(document.activeElement);
      details.open = false;
      if (isEscape && hadFocus) details.querySelector('summary')?.focus();
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);

  return (
    // Spanning: the details steps out of positioning below `sm`, so the panel anchors to the
    // container and stretches across it; from `sm` it hangs from the toggle as every Menu does.
    <details
      ref={ref}
      open={isInitiallyOpen}
      className={shouldSpanContainerOnPhone ? 'sm:relative' : 'relative'}
    >
      <summary aria-label={label} className={`cursor-pointer list-none ${triggerClassName}`}>
        {trigger}
        {label === undefined && <Icon name="chevronDown" className="size-4 shrink-0" />}
      </summary>
      <div
        onClick={(event) => {
          const isEdit = (event.target as Element).closest(`[${EDIT_BUTTON_ATTRIBUTE}]`);
          if (isEdit && ref.current) ref.current.open = false;
        }}
        className={`absolute z-10 mt-1 flex flex-col gap-3 rounded-lg ${FLOATING_CLASS} p-3 shadow-float ${
          shouldSpanContainerOnPhone
            ? 'inset-x-0 sm:right-0 sm:left-auto sm:w-72'
            : 'right-0 w-72 max-w-[calc(100vw-2rem)]'
        }`}
      >
        {children}
      </div>
    </details>
  );
}
