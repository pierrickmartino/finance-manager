'use client';

import { useEffect } from 'react';

/**
 * Brings the title a link names in its `#hash` into view once it has streamed in: the router looks
 * for it when the page opens, before the section holding it is there, and does not look again.
 */
export function LandOn({ id }: { id: string }): null {
  useEffect(() => {
    if (window.location.hash === `#${id}`) document.getElementById(id)?.scrollIntoView();
  }, [id]);
  return null;
}
