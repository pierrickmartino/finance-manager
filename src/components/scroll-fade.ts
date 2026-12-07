'use client';

import { useEffect, useState, type CSSProperties } from 'react';

/** Which sides of a sideways-scrolling box hide content past its edge. */
export interface ScrollEdges {
  before: boolean;
  after: boolean;
}

/** Under a pixel off either end counts as at the end: zoom leaves fractional scroll positions. */
const EDGE_TOLERANCE_PX = 1;

/** The fade's width at a side with more to see. */
const FADE = '2rem';

const NONE: ScrollEdges = { before: false, after: false };

/** Where a box stands in its sideways scroll: whether content hides before or after it. */
export function scrollEdges(box: {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}): ScrollEdges {
  const hidden = box.scrollWidth - box.clientWidth;
  if (hidden <= EDGE_TOLERANCE_PX) return NONE;
  return {
    before: box.scrollLeft > EDGE_TOLERANCE_PX,
    after: box.scrollLeft < hidden - EDGE_TOLERANCE_PX,
  };
}

/**
 * The mask fading out the side (or sides) with more to see, so a table cut at the edge reads as
 * one that scrolls; none when everything shows.
 */
export function scrollFadeMask({ before, after }: ScrollEdges): string | undefined {
  if (!before && !after) return undefined;
  const stops = [
    ...(before ? ['transparent 0', `#000 ${FADE}`] : ['#000 0']),
    ...(after ? [`#000 calc(100% - ${FADE})`, 'transparent 100%'] : ['#000 100%']),
  ];
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

/**
 * Where a sideways-scrolling box stands: a callback ref for the box, and which of its edges hide
 * content, kept current as it scrolls, resizes or its content changes width.
 */
export function useScrollEdges<Element extends HTMLElement>(): [
  ref: (box: Element | null) => void,
  edges: ScrollEdges,
] {
  const [box, setBox] = useState<Element | null>(null);
  const [edges, setEdges] = useState<ScrollEdges>(NONE);
  useEffect(() => {
    if (!box) return;
    const measure = () => {
      const next = scrollEdges(box);
      setEdges((current) =>
        current.before === next.before && current.after === next.after ? current : next,
      );
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(box);
    // Its content widening or narrowing (new figures) moves the edges as much as a resize does:
    // every child, as the content may not come first (a heatmap's screen-reader hint does).
    for (const child of box.children) resize.observe(child);
    box.addEventListener('scroll', measure, { passive: true });
    return () => {
      resize.disconnect();
      box.removeEventListener('scroll', measure);
    };
  }, [box]);
  return [setBox, edges];
}

/**
 * A sideways-scrolling box's fade: a callback ref for the box, and the style that fades whichever
 * edge hides content, kept current as it scrolls or resizes.
 */
export function useScrollFade<Element extends HTMLElement>(): [
  ref: (box: Element | null) => void,
  style: CSSProperties | undefined,
] {
  const [ref, edges] = useScrollEdges<Element>();
  const mask = scrollFadeMask(edges);
  return [ref, mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined];
}
