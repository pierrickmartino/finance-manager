'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useRef, type ReactNode } from 'react';
import type { ParamChanges } from '@/lib/drawer-param';
import { closeEditHref, isEditOpen, type EditTarget } from '@/lib/edit-param';
import { EDIT_BUTTON_ATTRIBUTE, editKey } from './edit-button';
import { ItemDrawer } from './item-drawer';
import { useClosestDialog } from './use-closest-dialog';

export { ItemDrawerForm as EditDrawerForm, useDrawerAction as useSaveAction } from './item-drawer';

interface EditDrawerProps extends EditTarget {
  /** The drawer's title and accessible name: "Edit Rule". */
  title: string;
  /** A line under the title: what the item is, or what saving does. */
  description?: ReactNode;
  /** An `EditDrawerForm` with the fields the item was added with, holding its values. */
  children: ReactNode;
  /** Delete, at the drawer's foot, unless the item's own view offers it beside Edit. */
  deletion?: ReactNode;
}

/**
 * The Edit drawer (GLOSSARY, ADR-0058): where an item is edited, in the drawer it is added in, open
 * while the URL reads `?edit=<kind>` (and `&item=<itemId>`, where the page shows several of the kind).
 * Place it beside the item's `EditButton`, once, with the same `kind` and `itemId`, and only while the
 * page shows the item. Its form saves through `useSaveAction`.
 */
export function EditDrawer({
  kind,
  itemId,
  title,
  description,
  children,
  deletion,
}: EditDrawerProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const marker = useRef<HTMLSpanElement>(null);
  // Over a modal `<dialog>` (the Transaction drawer) everything outside it is inert, so the drawer is
  // drawn inside it. Undefined until known, and nothing is mounted before: a drawer first seen closed
  // would take a direct link for one opened from the page, and step back out of the app as it closes.
  const dialog = useClosestDialog(marker);
  const closeHref = useCallback(
    (changes?: ParamChanges) => closeEditHref(pathname, searchParams, changes),
    [pathname, searchParams],
  );
  const focusEditButton = useCallback(() => {
    const key = CSS.escape(editKey({ kind, itemId }));
    const button = document.querySelector<HTMLElement>(`[${EDIT_BUTTON_ATTRIBUTE}="${key}"]`);
    // In a menu, which closed as the drawer opened: its toggle stands for the button.
    const toggle = button?.closest('details:not([open])')?.querySelector('summary');
    (toggle ?? button)?.focus();
  }, [kind, itemId]);
  return (
    <>
      <span ref={marker} hidden />
      {dialog !== undefined && (
        <ItemDrawer
          isOpen={isEditOpen(searchParams, { kind, itemId })}
          closeHref={closeHref}
          title={title}
          submitLabel="Save"
          description={description}
          onReturnFocus={focusEditButton}
          container={dialog}
        >
          {children}
          {deletion && <div className="mt-6 border-t border-rule pt-4">{deletion}</div>}
        </ItemDrawer>
      )}
    </>
  );
}
