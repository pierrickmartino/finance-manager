'use client';

import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useRef, type MouseEvent, type ReactNode } from 'react';
import { isPlainClick } from '@/components/period-segments';
import { TILE_RADIUS, ROW_LINK_IN_GROUP_CLASS } from '@/components/surface';
import { openTileOf, TILE_PARAM, type AccountTile } from '@/lib/accounts/links';
import { ADD_PARAM } from '@/lib/add-param';
import { GROW, layoutIdOf, OpenTile } from './open-tile';

/** One question about the Account: its answer at a glance, and the detail it grows into. */
export interface Tile {
  id: AccountTile;
  title: string;
  /** Its columns and rows on the grid. */
  span: string;
  /** Something in it asks for attention: its title says so, its words say what. */
  isWarning?: boolean;
  glance: ReactNode;
  detail: ReactNode;
  /** The Period control its detail carries. */
  control: ReactNode;
}

/**
 * The Ledger tab's tiles (ADR-0050). The open one is in the URL (`?tile=`), so it can be linked
 * to and the back button closes it; opening and closing only change the URL, reading nothing
 * again, so the tile grows at once.
 */
export function TileGrid({ tiles }: { tiles: readonly Tile[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  /** The tile focus goes back to once the open one has shrunk into it. */
  const lastOpened = useRef<AccountTile | null>(null);
  const openId = openTileOf(searchParams);
  const open = tiles.find(({ id }) => id === openId);

  const hrefOf = (id: AccountTile | null) => {
    const query = new URLSearchParams(searchParams);
    query.delete('selected');
    if (id) query.set(TILE_PARAM, id);
    else query.delete(TILE_PARAM);
    return query.size > 0 ? `${pathname}?${query}` : pathname;
  };
  const go = (id: AccountTile | null) => {
    lastOpened.current = id ?? openId;
    window.history.pushState(null, '', hrefOf(id));
  };
  const onOpen = (id: AccountTile) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    go(id);
  };

  return (
    <MotionConfig reducedMotion="user">
      {/* No fill and no edge: space alone parts the tiles. The grid reaches out by a tile's inset, so
          what is inside lines up with the page. */}
      <div className="-mx-4 grid grid-cols-1 gap-x-2 gap-y-3 md:grid-cols-6 xl:auto-rows-[9.5rem] xl:grid-cols-12">
        {tiles.map(({ id, title, span, isWarning, glance }) => (
          <motion.section
            key={id}
            layoutId={layoutIdOf(id)}
            transition={GROW}
            style={{ borderRadius: TILE_RADIUS }}
            aria-labelledby={`${id}-tile`}
            className={`group relative flex min-w-0 flex-col overflow-hidden p-4 ${span}`}
          >
            <h2
              id={`${id}-tile`}
              className={`text-sm font-medium ${ROW_LINK_IN_GROUP_CLASS} ${isWarning ? 'text-warning' : 'text-muted group-hover:text-ink'}`}
            >
              <Link
                href={hrefOf(id)}
                scroll={false}
                prefetch={false}
                aria-haspopup="dialog"
                data-tile={id}
                onClick={onOpen(id)}
                className="after:absolute after:inset-0 after:cursor-zoom-in"
              >
                {title}
              </Link>
            </h2>
            <div className="mt-2 flex min-h-0 flex-1 flex-col">{glance}</div>
          </motion.section>
        ))}
      </div>
      {/* An Add drawer opened from a tile takes its place at once: a modal would hold it back. */}
      {!searchParams.has(ADD_PARAM) && (
        <AnimatePresence
          initial={false}
          onExitComplete={() => {
            if (openTileOf(new URLSearchParams(window.location.search))) return;
            document
              .querySelector<HTMLElement>(`[data-tile="${lastOpened.current}"]`)
              ?.focus({ preventScroll: true });
          }}
        >
          {open && (
            <OpenTile
              key={open.id}
              id={open.id}
              title={open.title}
              control={open.control}
              onClose={() => go(null)}
            >
              {open.detail}
            </OpenTile>
          )}
        </AnimatePresence>
      )}
    </MotionConfig>
  );
}
