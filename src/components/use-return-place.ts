'use client';

import { useEffect, useState } from 'react';
import { parsePlace, placeKey, serializePlace } from '@/lib/reporting/return-place';

/** The page's key: where it is now, path and query. */
const currentKey = () => placeKey(window.location.pathname, window.location.search);

/**
 * Keeps a scrolling table's place across a Drill-down (`ReturnPlace`): opening one of its links
 * notes the box's scroll and the link, and coming back to the page scrolls the box there again
 * and focuses that link, so the reader picks up where they left off. Read once, then forgotten.
 */
export function useReturnPlace<Box extends HTMLElement>(): (box: Box | null) => void {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    if (!box) return;
    const key = currentKey();
    const place = parsePlace(sessionStorage.getItem(key), Date.now());
    sessionStorage.removeItem(key);
    if (place) {
      box.scrollTo({ left: place.left, top: place.top });
      const link = [...box.querySelectorAll('a')].find(
        (anchor) => anchor.getAttribute('href') === place.href,
      );
      link?.focus({ preventScroll: true });
    }

    const remember = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest('a');
      if (!link || !box.contains(link)) return;
      const left = box.scrollLeft;
      const top = box.scrollTop;
      sessionStorage.setItem(
        key,
        serializePlace({ left, top, href: link.getAttribute('href'), at: Date.now() }),
      );
    };
    box.addEventListener('click', remember, { capture: true });
    return () => box.removeEventListener('click', remember, { capture: true });
  }, [box]);

  return setBox;
}
