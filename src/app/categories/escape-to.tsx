'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** What takes Escape for itself while it is open. */
const OPEN_LAYERS = 'details[open], dialog[open], [role="dialog"], [role="menu"], [role="listbox"]';

/**
 * Escape opens `href`: the Categories page leaves the Category in focus for its whole group, and an
 * open group for the flow alone.
 * Escape stays with what already takes it: an open menu or dialog closes first, and a field being
 * typed in keeps it.
 */
export function EscapeTo({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector(OPEN_LAYERS)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      router.push(href, { scroll: false });
    }
    // Capture: Menu closes on the same key, and must be seen open here first.
    document.addEventListener('keydown', onKeyDown, { capture: true });
    return () => document.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [href, router]);
  return null;
}
