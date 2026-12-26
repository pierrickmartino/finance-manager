'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { editHref, type EditTarget } from '@/lib/edit-param';
import { GHOST_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from './surface';

/** Marks an item's Edit button by its target (`editKey`), where focus goes back to as its Edit drawer closes. */
export const EDIT_BUTTON_ATTRIBUTE = 'data-edit-button';

/** One name per Edit drawer of a page. */
export const editKey = ({ kind, itemId = '' }: EditTarget): string => `${kind}:${itemId}`;

interface EditButtonProps extends EditTarget {
  /** In a page's header, as its `secondary` action: an edged button beside the main one. */
  isInHeader?: boolean;
  /** Its accessible name, when what it says is only "Edit": "Edit Alex". */
  label?: string;
  /** "Edit Rule". */
  children: ReactNode;
}

/**
 * An item's Edit button (ADR-0058): a quiet button where the item is shown, or the header's secondary
 * action on the item's own page, opening its Edit drawer through `?edit=<kind>`, the page's other
 * parameters kept.
 */
export function EditButton({ kind, itemId, isInHeader = false, label, children }: EditButtonProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <Link
      href={editHref(pathname, searchParams, { kind, itemId })}
      scroll={false}
      aria-label={label}
      className={`touch-target ${isInHeader ? SECONDARY_BUTTON_CLASS : GHOST_BUTTON_CLASS}`}
      {...{ [EDIT_BUTTON_ATTRIBUTE]: editKey({ kind, itemId }) }}
    >
      {children}
    </Link>
  );
}
