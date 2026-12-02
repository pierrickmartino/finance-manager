'use client';

/* PROTOTYPE — throwaway client bits for the drawer variants (prototype-drawer.tsx). */

import { useLayoutEffect } from 'react';
import { useGuardedPush } from '@/components/unsaved-changes';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Esc closes the drawer, unless typing or another dialog (a picker, the bulk dock) is open. */
export function EscapeTo({ href }: { href: string }): null {
  const go = useGuardedPush();
  useLayoutEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || isTyping(event.target)) return;
      const dialogs = document.querySelectorAll<HTMLElement>(
        'dialog[open], [role="dialog"]:not([data-prototype-drawer])',
      );
      if ([...dialogs].some((dialog) => dialog.checkVisibility())) return;
      event.preventDefault();
      go(href);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [go, href]);
  return null;
}

/** Keeps the open row in view, so the list and the drawer stay in step (`j` / `k`). */
export function RevealOpenRow({ id, isTop = false }: { id: string; isTop?: boolean }): null {
  useLayoutEffect(() => {
    // Under a bottom sheet, the open row goes to the top, the only part of the list in view.
    document
      .querySelector(`[data-prototype-row="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: isTop ? 'start' : 'nearest' });
  }, [id, isTop]);
  return null;
}

/** Scrolls the drawer back to its top when it shows another Transaction. */
export function ResetScroll({ targetId, id }: { targetId: string; id: string }): null {
  useLayoutEffect(() => {
    document.getElementById(targetId)?.scrollTo({ top: 0 });
  }, [targetId, id]);
  return null;
}
