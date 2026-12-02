'use client';

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  ViewTransition,
  type ReactElement,
  type ReactNode,
} from 'react';
import { isMorphing, type MorphPart } from '@/lib/transaction-morph';

interface DetailsOnScreen {
  /** Counts a Transaction detail header in until the returned function counts it out. */
  show: () => () => void;
  /** Whether any Transaction detail header is mounted. */
  isAnyShown: () => boolean;
}

const DetailsOnScreenContext = createContext<DetailsOnScreen | null>(null);

/**
 * Wraps the Transactions list and its Transaction details, and keeps count of the detail
 * headers on screen across navigations between them, so a loading skeleton can tell whether it
 * replaces another detail (`useIsFromDetail`). Outside it, a skeleton always morphs.
 */
export function TransactionMorphScope({ children }: { children: ReactNode }): ReactElement {
  const detailsShown = useRef(0);
  const details = useMemo<DetailsOnScreen>(
    () => ({
      show() {
        detailsShown.current += 1;
        return () => {
          detailsShown.current -= 1;
        };
      },
      isAnyShown: () => detailsShown.current > 0,
    }),
    [],
  );
  return <DetailsOnScreenContext value={details}>{children}</DetailsOnScreenContext>;
}

/*
 * Counts a Transaction detail header in while it is mounted. In a layout effect, which runs in
 * the commit itself: React holds passive effects back until a running view transition ends.
 */
function useCountDetailShown(part: MorphPart): void {
  const details = useContext(DetailsOnScreenContext);
  useLayoutEffect(() => {
    if (part !== 'detail' || !details) return;
    return details.show();
  }, [part, details]);
}

/**
 * For the loading skeleton: whether another Transaction detail was on screen when it started
 * loading. Read once, while the skeleton first renders: the detail it replaces is unmounted only
 * when the skeleton commits.
 */
function useIsFromDetail(part: MorphPart): boolean {
  const details = useContext(DetailsOnScreenContext);
  const [isFromDetail] = useState(() => part === 'loading' && (details?.isAnyShown() ?? false));
  return isFromDetail;
}

interface TransactionMorphProps {
  transactionId: string;
  part: MorphPart;
  /** One element: a header. */
  children: ReactNode;
}

/**
 * Names `children` after the Transaction, so "Full page" morphs the Transaction drawer's header
 * into the Transaction detail's header, and going back reverses it. Nothing else animates: a
 * boundary never enters, leaves or updates on its own, so opening the drawer or stepping it to
 * another Transaction stays instant, and so does stepping from one Transaction detail to another.
 */
export function TransactionMorph({
  transactionId,
  part,
  children,
}: TransactionMorphProps): ReactElement {
  useCountDetailShown(part);
  const fromDetail = useIsFromDetail(part);
  const isNamed = isMorphing(part, fromDetail);
  return (
    // A boundary that gains or loses the name is a new one: React tracks a name from its
    // boundary's mount to its unmount, so naming or unnaming a mounted one would leave the name
    // counted as taken. Not keyed by the Transaction: the drawer moving to another one must stay
    // an update, since a new boundary would crossfade the page.
    <ViewTransition
      key={isNamed ? 'named' : 'unnamed'}
      name={isNamed ? `transaction-${transactionId}` : 'auto'}
      share="auto"
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
