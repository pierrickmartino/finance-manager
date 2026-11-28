'use client';

import { useRouter } from 'next/navigation';
import {
  useState,
  type Dispatch,
  type FocusEvent,
  type SetStateAction,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { nearestIndex, steppedIndex } from '@/lib/reporting/plot-pointer';

/**
 * How a line chart's plot is read by pointer and keyboard (docs/design-system.md, "Charts").
 * Hovering, or the arrow keys, picks a point and shows its figures. A click opens what the
 * chart says is under the pointer; from the keyboard, Enter (or Tab) moves to the figures' own
 * links. A touch has no hover: its first tap on a point shows the figures, which can then be
 * tapped, and a second tap on it opens what is under it.
 */

/**
 * What a click on the plot opens: the link for point `index` at `height` down the plot, from 0
 * at its top to 100 at its foot (the same box the chart's geometry is drawn in).
 */
export type PlotHrefAt = (index: number, height: number) => string;

/** How far across the plot the pointer is, from 0 at its left edge to 1 at its right. */
function alongAt(event: MouseEvent<HTMLElement>): number {
  const box = event.currentTarget.getBoundingClientRect();
  return box.width === 0 ? 0 : (event.clientX - box.left) / box.width;
}

/** How far down the plot the pointer is, from 0 at its top to 100 at its foot. */
function heightAt(event: MouseEvent<HTMLElement>): number {
  const box = event.currentTarget.getBoundingClientRect();
  return box.height === 0 ? 0 : ((event.clientY - box.top) / box.height) * 100;
}

/** Marks the picked point's figures, where Enter sends focus to their first link. */
export const PLOT_FIGURES_ATTRIBUTE = 'data-plot-figures';

export interface PlotPointer {
  /** The picked point's index, or null. */
  active: number | null;
  /** The picked point's figures take taps: it was picked by touch or a pen, not a mouse. */
  isTappable: boolean;
  /** The plot's control: the overlay the pointer and keyboard act on. */
  controlProps: HTMLAttributes<HTMLDivElement>;
  /** On the box holding the control and the figures: focus leaving both drops the point. */
  onBlur: (event: FocusEvent<HTMLElement>) => void;
}

/** Which point of a chart is picked, and how a touch picks one before opening it. */
export interface TapToShow {
  /** The picked point's index, or null. */
  active: number | null;
  setActive: Dispatch<SetStateAction<number | null>>;
  /** The last pointer was a touch or a pen, not a mouse: the picked figures take taps. */
  isTappable: boolean;
  /** On the chart (or its capture phase): which kind of pointer is acting. */
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  /**
   * For a click on point `index`: a touch with no hover shows it first, so this picks it and
   * says the click is spent (true); a second tap on the picked point, or a mouse, opens it.
   */
  picksOnTap: (index: number) => boolean;
}

/**
 * A chart's picked point, shared by the line charts' plots and the bars flow's pairs: hovering
 * or focusing picks one, and a touch's first tap on a point shows its figures, its second opens it.
 */
export function useTapToShow(): TapToShow {
  const [active, setActive] = useState<number | null>(null);
  const [pointerType, setPointerType] = useState('mouse');
  const isTappable = pointerType !== 'mouse';
  return {
    active,
    setActive,
    isTappable,
    onPointerDown: (event) => setPointerType(event.pointerType),
    picksOnTap: (index) => {
      if (!isTappable || index === active) return false;
      setActive(index);
      return true;
    },
  };
}

/**
 * A line chart's plot of `count` evenly spaced points, read by pointer and keyboard. The chart
 * draws the picked point and its figures (marked with `PLOT_FIGURES_ATTRIBUTE`, beside the
 * control in the same box) and says, through `hrefAt`, what a click opens.
 */
export function usePlotPointer(count: number, hrefAt: PlotHrefAt): PlotPointer {
  const router = useRouter();
  const { active, setActive, isTappable, onPointerDown, picksOnTap } = useTapToShow();

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const index = nearestIndex(alongAt(event), count);
    if (picksOnTap(index)) return;
    // The point shown: a click's whole-pixel position can land on a dense plot's neighbour.
    router.push(hrefAt(active ?? index, heightAt(event)));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' && active !== null) {
      event.preventDefault();
      // The figures sit beside the control, in the same box.
      event.currentTarget.parentElement
        ?.querySelector<HTMLElement>(`[${PLOT_FIGURES_ATTRIBUTE}] a`)
        ?.focus();
      return;
    }
    const next = steppedIndex(event.key, active ?? count - 1, count);
    if (next === null) return;
    event.preventDefault();
    setActive(next);
  };

  const onMouse = (event: PointerEvent<HTMLDivElement>, index: number | null) => {
    if (event.pointerType === 'mouse') setActive(index);
  };

  return {
    active,
    isTappable,
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
    },
    controlProps: {
      onPointerDown,
      onPointerMove: (event) => onMouse(event, nearestIndex(alongAt(event), count)),
      onPointerLeave: (event) => onMouse(event, null),
      onClick,
      onFocus: (event) => {
        // Focus from the keyboard picks the latest point; a pointer picks its own.
        if (event.currentTarget.matches(':focus-visible')) {
          setActive((current) => current ?? count - 1);
        }
      },
      onKeyDown,
    },
  };
}
