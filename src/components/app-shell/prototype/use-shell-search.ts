'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { trailOf, type SearchEntry, type Trail } from './search-model';

/** PROTOTYPE: throwaway. The streamed index: empty until it arrives. */
export function useSearchIndex(served: Promise<SearchEntry[]>): SearchEntry[] {
  const [index, setIndex] = useState<SearchEntry[]>([]);
  useEffect(() => {
    let isCurrent = true;
    void served.then((entries) => isCurrent && setIndex(entries));
    return () => {
      isCurrent = false;
    };
  }, [served]);
  return index;
}

/** Where the reader stands. */
export function useTrail(index: SearchEntry[]): Trail {
  return trailOf(usePathname(), new URLSearchParams(useSearchParams()), index);
}

/** Cmd/Ctrl+K anywhere, or `/` outside a field, calls `open`. */
export function useSearchShortcut(open: () => void): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isTyping =
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, select, [contenteditable]') !== null;
      const isModK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      if (!isModK && (event.key !== '/' || isTyping)) return;
      event.preventDefault();
      open();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);
}
