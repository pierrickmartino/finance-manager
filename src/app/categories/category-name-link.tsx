'use client';

import { ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { useState, useTransition, type KeyboardEvent } from 'react';
import type { ActionResult } from '@/server/actions';

type Shift = (previous: ActionResult<unknown> | null) => Promise<ActionResult<unknown>>;

interface CategoryNameLinkProps {
  id: string;
  name: string;
  href: string;
  isFocus: boolean;
  /** Moves the Category one place up; absent for the first. */
  moveUp?: Shift;
  /** Moves the Category one place down; absent for the last. */
  moveDown?: Shift;
}

/**
 * A Category's name, narrowing the pane to it. With focus on it, Alt+↑ and Alt+↓ move the
 * Category one place in its group, the way the row menu's Move up and Move down do, and focus
 * stays on it.
 */
export function CategoryNameLink({
  id,
  name,
  href,
  isFocus,
  moveUp,
  moveDown,
}: CategoryNameLinkProps) {
  const [isPending, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState('');
  const linkId = `category-${id}`;

  const onKeyDown = (event: KeyboardEvent<HTMLAnchorElement>) => {
    const isUp = event.key === 'ArrowUp';
    if (!event.altKey || (!isUp && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const shift = isUp ? moveUp : moveDown;
    if (!shift || isPending) return;
    const direction = isUp ? 'up' : 'down';
    startTransition(async () => {
      const result = await shift(null);
      setAnnouncement(result.ok ? `${name} moved ${direction}.` : result.error);
      // The row is moved in the list, which can take focus from it: hand it back.
      requestAnimationFrame(() => document.getElementById(linkId)?.focus());
    });
  };

  return (
    <>
      <Link
        id={linkId}
        href={href}
        scroll={false}
        aria-current={isFocus ? 'true' : undefined}
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        title="Alt+↑ or Alt+↓ moves it in the group"
        onKeyDown={onKeyDown}
        className={`text-sm font-medium break-words pointer-coarse:py-3 ${ROW_LINK_CLASS} ${isPending ? 'opacity-50' : ''}`}
      >
        {name}
      </Link>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
