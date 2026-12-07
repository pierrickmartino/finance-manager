'use client';

import { useEffect, useState, type CSSProperties } from 'react';

/** The widths of the columns a table holds at its right edge: Total, then any Average. */
export interface PinnedWidths {
  total: number;
  average: number | null;
}

/** Where the pinned columns stand, in pixels from the scrolling box's right edge. */
export interface PinnedOffsets {
  /** Total's `right`: past the Average and the spacing either side of it, or one spacing in. */
  totalRight: number;
  /** How much of the box the pinned columns cover, the spacing before Total included. */
  pinnedWidth: number;
}

/**
 * Total held one border spacing left of the Average, the Average one spacing in from the right
 * (as the first column is from the left); Total alone one spacing in when there is no Average.
 */
export function pinnedOffsets({ total, average }: PinnedWidths, spacing: number): PinnedOffsets {
  const totalRight = average === null ? spacing : spacing + average + spacing;
  return { totalRight, pinnedWidth: totalRight + total + spacing };
}

/** The table's border spacing between columns: Tailwind's `border-spacing-x-1`. */
const SPACING_PX = 4;

/**
 * The pinned columns' offsets for a table whose Total and Average heads carry `data-pin`, as CSS
 * variables on the scrolling box: `--total-right` for Total's `right`, and `--pinned-width` for
 * the box's `scroll-padding-right`, so a figure reached with the arrows scrolls clear of them.
 * Kept current as the heads change width; `version` changes when the table's columns do (an
 * Average column comes or goes), so they are found again. Whether they are held at all is the
 * CSS's to say.
 */
export function usePinnedColumns<Element extends HTMLElement>(
  version: unknown,
): [ref: (box: Element | null) => void, style: CSSProperties | undefined] {
  const [box, setBox] = useState<Element | null>(null);
  const [offsets, setOffsets] = useState<PinnedOffsets | null>(null);
  useEffect(() => {
    if (!box) return;
    const total = box.querySelector<HTMLElement>('[data-pin="total"]');
    if (!total) return;
    const average = box.querySelector<HTMLElement>('[data-pin="average"]');
    const measure = () => {
      const next = pinnedOffsets(
        { total: total.offsetWidth, average: average?.offsetWidth ?? null },
        SPACING_PX,
      );
      setOffsets((current) =>
        current?.totalRight === next.totalRight && current.pinnedWidth === next.pinnedWidth
          ? current
          : next,
      );
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(total);
    if (average) resize.observe(average);
    return () => resize.disconnect();
  }, [box, version]);
  return [
    setBox,
    offsets
      ? ({
          '--total-right': `${offsets.totalRight}px`,
          '--pinned-width': `${offsets.pinnedWidth}px`,
        } as CSSProperties)
      : undefined,
  ];
}
