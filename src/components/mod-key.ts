'use client';

import { useSyncExternalStore } from 'react';

/** Apple platforms name the Command key ⌘; every other one uses Ctrl. */
const APPLE_PLATFORM = /Mac|iPhone|iPad|iPod/;

const subscribe = (): (() => void) => () => {};
const clientLabel = (): string => (APPLE_PLATFORM.test(navigator.platform) ? '⌘' : 'Ctrl');
const serverLabel = (): string => 'Ctrl';

/**
 * The key cap of the modifier a Cmd/Ctrl shortcut takes on this device: ⌘ on a Mac, Ctrl
 * elsewhere. "Ctrl" on the server and while hydrating, then the device's own.
 */
export function useModKeyLabel(): string {
  return useSyncExternalStore(subscribe, clientLabel, serverLabel);
}
