'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, type ReactNode } from 'react';
import { closeAddHref, readAddKind, type AddKind } from '@/lib/add-param';
import type { ParamChanges } from '@/lib/drawer-param';
import { ADD_BUTTON_ATTRIBUTE } from './add-button';
import { ItemDrawer } from './item-drawer';

export {
  isAddAnother,
  ItemDrawerForm as AddDrawerForm,
  useDrawerAction as useCreateAction,
  useItemDrawer as useAddDrawer,
} from './item-drawer';

/** Focuses the page's Add button, where focus goes back to as the drawer closes. */
function focusAddButton(): void {
  document.querySelector<HTMLElement>(`[${ADD_BUTTON_ATTRIBUTE}]`)?.focus();
}

interface AddDrawerProps {
  /** The kind this drawer creates: it is open while the page's URL reads `?add=<kind>`. */
  kind: AddKind;
  /** The drawer's title and accessible name, and its submit button's label: "Add Bank". */
  title: string;
  /** A line under the title saying what the item is. */
  description?: ReactNode;
  /**
   * Offers "Add and add another" beside the submit button, for items entered in batches (Manual
   * transactions): the form, told by `isAddAnother`, keeps the drawer open for the next one.
   */
  canAddAnother?: boolean;
  /**
   * What the drawer holds: an `AddDrawerForm` with the item's fields, or, while a prerequisite is
   * missing, a notice linking to the prerequisite's own Add drawer (then the footer offers only
   * Cancel).
   */
  children: ReactNode;
  /**
   * Query parameters that belong to this drawer (`fromTransaction` for a Rule prefilled from a
   * Transaction): dropped with `?add` as it closes, so opening it again starts afresh.
   */
  ownParams?: readonly string[];
}

/**
 * The Add drawer (GLOSSARY, ADR-0058): the only place an item is created. It comes from the right,
 * a form's width and the screen's full height, the whole width on a phone, open while the URL reads
 * `?add=<kind>`; its form scrolls inside it, Cancel and the submit button always in view at its
 * foot. Esc, the dimmed page, a swipe to the right, Cancel and the browser's Back close it, asking
 * "Discard unsaved changes?" first when the form was changed; closing drops `?add` and keeps the
 * other parameters, and focus goes back to the Add button. A create closes it through
 * `useAddDrawer().finish`, and the page's status region, drawn here, announces the new item.
 * Place it once per kind on the page, beside its `AddButton`.
 */
export function AddDrawer({
  kind,
  title,
  description,
  canAddAnother,
  children,
  ownParams,
}: AddDrawerProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const closeHref = useCallback(
    (changes?: ParamChanges) => {
      const dropped = Object.fromEntries((ownParams ?? []).map((name) => [name, null]));
      return closeAddHref(pathname, searchParams, { ...dropped, ...changes });
    },
    [pathname, searchParams, ownParams],
  );
  return (
    <ItemDrawer
      isOpen={readAddKind(searchParams) === kind}
      closeHref={closeHref}
      title={title}
      submitLabel={title}
      description={description}
      canAddAnother={canAddAnother}
      onReturnFocus={focusAddButton}
    >
      {children}
    </ItemDrawer>
  );
}
