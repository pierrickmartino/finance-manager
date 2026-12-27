'use client';

import { useSyncExternalStore } from 'react';
import { createSharedSubscription } from '@/lib/shared-subscription';

const TOUCH_QUERY = '(pointer: coarse)';

const touchChanges = createSharedSubscription((onChange) => {
  const query = window.matchMedia(TOUCH_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
});

/**
 * Whether the screen is touched, for a drawing that places its controls in pixels; anything else
 * takes `pointer-coarse:` in CSS. As if it were not while server-rendering.
 */
export const useIsTouch = (): boolean =>
  useSyncExternalStore(
    touchChanges.subscribe,
    () => window.matchMedia(TOUCH_QUERY).matches,
    () => false,
  );
