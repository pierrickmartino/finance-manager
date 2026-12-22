import type { ReactNode } from 'react';

/** PROTOTYPE, throwaway. The page's real sections, rendered on the server. */
export type Slots = Record<
  'statement' | 'recent' | 'balances' | 'spending' | 'intervals' | 'flow' | 'fx' | 'insight',
  ReactNode
>;
