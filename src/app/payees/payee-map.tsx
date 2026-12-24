'use client';

import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { FilterBox } from '@/components/filter-box';
import { useTypedFilter } from '@/components/use-typed-filter';
import { LocationFields } from './form-location';
import { payeesHref, type PayeesPageLocation } from './location';
import { totalMoneyOut, type MapPayee } from './map-model';
import { GROW, STILL } from './motion';
import { OpenPayee } from './open-payee';
import { PayeesOnMap } from './payees-on-map';
import { useMapSize } from './use-map-size';
import { filterPayees, payeeHref } from './view';

interface PayeeMapProps {
  /** Every Payee, A-Z. */
  payees: readonly MapPayee[];
  /** The page's location: `payeeId` is the open Payee's, when it exists. */
  location: PayeesPageLocation;
  periodLabel: string;
  /** The open Payee's detail; null for the map. */
  detail: ReactNode;
}

/**
 * The Payees the map draws. Under an open Payee it holds still, whatever the page reads again (a new
 * Period, an edit): a tile appearing there would take the open detail's place in their shared
 * layout. It catches up as the Payee closes.
 */
function useDrawnPayees(payees: readonly MapPayee[], isCovered: boolean): readonly MapPayee[] {
  const [drawn, setDrawn] = useState(payees);
  if (!isCovered && drawn !== payees) setDrawn(payees);
  return isCovered ? drawn : payees;
}

/**
 * Moves focus with what grows: to the way back as a Payee opens, and back to its tile as it
 * closes. Nothing moves as the page loads.
 */
function useFocusAsItOpens(
  container: RefObject<HTMLElement | null>,
  openId: string | undefined,
): void {
  const previousId = useRef(openId);
  useEffect(() => {
    const closedId = previousId.current;
    if (closedId === openId) return;
    previousId.current = openId;
    const selector = openId === undefined ? `[data-payee="${closedId}"]` : '[data-back-to-map]';
    const root = container.current;
    root?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    // Opened from far down the map (a phone), it starts above the screen.
    if (openId !== undefined && root && root.getBoundingClientRect().top < 0) {
      root.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [container, openId]);
}

/**
 * The Payees page (ADR-0052): the Period's money out as a map, a tile per Payee as large as what it
 * cost. A tile grows into the Payee's detail (`?payee=`); those too small to read are one tile that
 * grows into a map of their own. Payees with no money out are named under it.
 */
export function PayeeMap({ payees, location, periodLabel, detail }: PayeeMapProps) {
  const router = useRouter();
  const isReduced = useReducedMotion();
  const { ref, size, isSettled } = useMapSize();
  const filter = useTypedFilter(location.query, (query) => payeesHref({ ...location, query }));
  const openId = detail ? location.payeeId : undefined;
  const drawn = useDrawnPayees(payees, openId !== undefined);
  const mapHref = payeesHref({ ...location, payeeId: undefined });
  useFocusAsItOpens(ref, openId);

  const close = useCallback(() => router.push(mapHref, { scroll: false }), [mapHref, router]);

  return (
    // Every movement below takes this transition, so reduced motion stills them all, sizes included.
    <MotionConfig reducedMotion="user" transition={isReduced || !isSettled ? STILL : GROW}>
      <div ref={ref} className="relative">
        <motion.nav
          aria-label="Payees"
          inert={openId !== undefined}
          aria-hidden={openId !== undefined}
          initial={false}
          animate={{ opacity: openId === undefined ? 1 : 0 }}
          // Under the open Payee it keeps its place, so the tile shrinks back to where it was.
          className={
            openId === undefined
              ? 'flex flex-col gap-4'
              : 'absolute inset-0 flex flex-col gap-4 overflow-hidden'
          }
        >
          <PayeesOnMap
            payees={filterPayees(drawn, filter.query)}
            allOutMinor={totalMoneyOut(drawn)}
            size={size}
            periodLabel={periodLabel}
            openId={openId}
            query={filter.query}
            hrefOf={(id) => payeeHref(id, { ...location, query: filter.query })}
            filter={
              <FilterBox label="Filter Payees" action="/payees" filter={filter}>
                <LocationFields location={location} omit={['q', 'payee']} />
              </FilterBox>
            }
          />
        </motion.nav>
        <AnimatePresence initial={false}>
          {openId !== undefined && (
            <OpenPayee key={openId} payeeId={openId} onClose={close}>
              {detail}
            </OpenPayee>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
