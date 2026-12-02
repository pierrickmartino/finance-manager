'use client';

/* PROTOTYPE — throwaway client bits for the navigation variants (prototype-nav-variants.tsx). */

import { useLayoutEffect } from 'react';
import { useGuardedPush } from '@/components/unsaved-changes';

/** Esc leaves the Transaction for its list, as closing a sheet would (variant D). */
export function EscapeTo({ href }: { href: string }): null {
  const go = useGuardedPush();
  useLayoutEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const dialogs = document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"]');
      if ([...dialogs].some((dialog) => dialog.checkVisibility())) return;
      event.preventDefault();
      go(href);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [go, href]);
  return null;
}

/** Scrolls the rail's open row into view inside the rail (variant C). */
export function RevealCurrentRow({ railId }: { railId: string }): null {
  useLayoutEffect(() => {
    const rail = document.getElementById(railId);
    const row = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!rail || !row) return;
    rail.scrollTop = row.offsetTop - rail.clientHeight / 2 + row.clientHeight / 2;
  });
  return null;
}
