'use client';

import { useSyncExternalStore } from 'react';
import { minWidthQuery } from '@/lib/breakpoints';
import { createSharedSubscription } from '@/lib/shared-subscription';

const WIDE_QUERY = minWidthQuery('lg');

const widthChanges = createSharedSubscription((onChange) => {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
});

/**
 * Whether the register has room for its pane beside it (`lg`). As if it had while
 * server-rendering: the pane is hidden in CSS below, so a phone never sees it.
 */
export const useIsWide = (): boolean =>
  useSyncExternalStore(
    widthChanges.subscribe,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
