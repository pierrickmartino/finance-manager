'use client';

import { useEffect, useState } from 'react';
import { useModKeyLabel } from '@/components/mod-key';
import { KEY_HINT_CLASS } from '@/components/surface';
import { BAR_BUTTON_CLASS } from './bar-styles';
import { Icon } from './icon';
import { SearchPalette } from './search-palette';
import type { ServedSearchItems } from './stream-search-items';

/** True for Cmd/Ctrl+K anywhere, and `/` outside a field. */
function opensSearch(event: KeyboardEvent): boolean {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') return true;
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return false;
  const { target } = event;
  return !(
    target instanceof HTMLElement &&
    target.closest('input, textarea, select, [contenteditable]') !== null
  );
}

/** A dialog or the Add drawer holds the page: the search waits until it is closed. */
const isModalOpen = (): boolean =>
  document.querySelector('dialog[open], [data-vaul-drawer]') !== null;

/** The bar's search: opens the palette, as Cmd/Ctrl+K and `/` do. */
export function SearchButton({ served }: { served: ServedSearchItems }) {
  const modKey = useModKeyLabel();
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || !opensSearch(event)) return;
      event.preventDefault();
      if (!isModalOpen()) setIsOpen(true);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        aria-label="Search everything"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K /"
        onClick={() => setIsOpen(true)}
        className={`${BAR_BUTTON_CLASS} shrink-0 pointer-coarse:min-w-11 pointer-coarse:justify-center`}
      >
        <Icon name="search" />
        <span className="hidden sm:inline">Search</span>
        <kbd aria-hidden="true" className={`hidden md:inline ${KEY_HINT_CLASS}`}>
          {modKey} K
        </kbd>
      </button>
      {isOpen && <SearchPalette served={served} onClose={() => setIsOpen(false)} />}
    </>
  );
}
