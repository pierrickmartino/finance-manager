'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useRef, type ReactNode } from 'react';
import type { ParamChanges } from '@/lib/drawer-param';
import { closeEditHref, readEditKind, type EditKind } from '@/lib/edit-param';
import { EDIT_BUTTON_ATTRIBUTE } from './edit-button';
import { ItemDrawer } from './item-drawer';
import { useClosestDialog } from './use-closest-dialog';

export { ItemDrawerForm as EditDrawerForm, useDrawerAction as useSaveAction } from './item-drawer';

interface EditDrawerProps {
  /** The kind this drawer edits: it is open while the page's URL reads `?edit=<kind>`. */
  kind: EditKind;
  /** The drawer's title and accessible name: "Edit Rule". */
  title: string;
  /** A line under the title: what the item is, or what saving does. */
  description?: ReactNode;
  /** An `EditDrawerForm` with the fields the item was added with, holding its values. */
  children: ReactNode;
}

/**
 * The Edit drawer (GLOSSARY, ADR-0058): where an item is edited, in the drawer it is added in, open
 * while the URL reads `?edit=<kind>`. Place it beside the item's `EditButton`, once, and only while
 * the page has an item of that kind open. Its form saves through `useSaveAction`.
 */
export function EditDrawer({ kind, title, description, children }: EditDrawerProps) {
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
  const focusEditButton = useCallback(
    () => document.querySelector<HTMLElement>(`[${EDIT_BUTTON_ATTRIBUTE}="${kind}"]`)?.focus(),
    [kind],
  );
  return (
    <>
      <span ref={marker} hidden />
      {dialog !== undefined && (
        <ItemDrawer
          isOpen={readEditKind(searchParams) === kind}
          closeHref={closeHref}
          title={title}
          submitLabel="Save"
          description={description}
          onReturnFocus={focusEditButton}
          container={dialog}
        >
          {children}
        </ItemDrawer>
      )}
    </>
  );
}
