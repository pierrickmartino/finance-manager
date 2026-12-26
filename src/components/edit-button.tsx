'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { editHref, type EditKind } from '@/lib/edit-param';
import { GHOST_BUTTON_CLASS } from './surface';

/** Marks an item's Edit button by its kind, where focus goes back to as its Edit drawer closes. */
export const EDIT_BUTTON_ATTRIBUTE = 'data-edit-button';

interface EditButtonProps {
  kind: EditKind;
  /** "Edit Rule". */
  children: ReactNode;
}

/**
 * An item's Edit button (ADR-0058): a quiet button where the item is shown, opening its Edit drawer
 * through `?edit=<kind>`, the page's other parameters kept.
 */
export function EditButton({ kind, children }: EditButtonProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <Link
      href={editHref(pathname, searchParams, kind)}
      scroll={false}
      className={`touch-target ${GHOST_BUTTON_CLASS}`}
      {...{ [EDIT_BUTTON_ATTRIBUTE]: kind }}
    >
      {children}
    </Link>
  );
}
