'use client';

import { useCallback, useEffect, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { nextCell, type Cell } from '@/lib/reporting/roving-grid';

/** Each body row's cells, as the link each holds (null for an empty cell). */
function linksOf(table: HTMLTableElement): (HTMLAnchorElement | null)[][] {
  return [...table.tBodies].flatMap((body) =>
    [...body.rows].map((row) => [...row.cells].map((cell) => cell.querySelector('a'))),
  );
}

/** Where `link` stands in the table's body, or null when it is not one of its cells' links. */
function cellOf(links: (HTMLAnchorElement | null)[][], link: Element | null): Cell | null {
  for (const [r, row] of links.entries()) {
    const c = row.indexOf(link as HTMLAnchorElement);
    if (c >= 0) return [r, c];
  }
  return null;
}

/** One link of the table takes Tab; every other is reached with the arrows. */
function makeCurrent(links: (HTMLAnchorElement | null)[][], current: HTMLAnchorElement | null) {
  for (const link of links.flat()) if (link) link.tabIndex = link === current ? 0 : -1;
}

/**
 * A table of links as one Tab stop (a roving focus, `nextCell`): Tab enters it at the link last
 * focused (the first at the start), the arrow keys walk its cells, Home and End go to the row's
 * ends and with Ctrl to the table's, and Tab leaves it. A link focused any other way (a click)
 * becomes the current one. `version` changes when the table's cells do, so they are read again.
 */
export function useRovingLinks(version: unknown): [
  ref: (table: HTMLTableElement | null) => void,
  handlers: {
    onKeyDown: (event: KeyboardEvent<HTMLTableElement>) => void;
    onFocus: (event: FocusEvent<HTMLTableElement>) => void;
  },
] {
  const [table, setTable] = useState<HTMLTableElement | null>(null);

  useEffect(() => {
    if (!table) return;
    const links = linksOf(table);
    const current = links.flat().find((link) => link?.tabIndex === 0) ?? links.flat().find(Boolean);
    makeCurrent(links, current ?? null);
  }, [table, version]);

  const onFocus = useCallback((event: FocusEvent<HTMLTableElement>) => {
    const links = linksOf(event.currentTarget);
    const { target } = event;
    if (target instanceof HTMLAnchorElement && cellOf(links, target)) makeCurrent(links, target);
  }, []);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLTableElement>) => {
    const links = linksOf(event.currentTarget);
    const at = cellOf(links, event.target as Element);
    if (!at) return;
    const grid = links.map((row) => row.map(Boolean));
    const to = nextCell(grid, at, event.key, { isTableWide: event.ctrlKey || event.metaKey });
    const target = to && links[to[0]]?.[to[1]];
    if (!target) return;
    event.preventDefault();
    makeCurrent(links, target);
    // Scrolled by hand: a focus scroll ignores the box's scroll-padding, so a figure could stop
    // under a sticky head or a pinned column; scrollIntoView keeps clear of them.
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);

  return [setTable, { onKeyDown, onFocus }];
}
