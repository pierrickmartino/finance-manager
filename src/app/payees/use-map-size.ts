import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export interface MapSize {
  width: number;
  height: number;
  /** The share of the map a Payee needs for its tile to show its name. */
  smallestShare: number;
}

/** Below this width the map stands taller than wide. */
const NARROW_PX = 640;
const HEIGHT_PX = 580;
const NARROW_HEIGHT_PX = 640;
/** The smallest tile's area: about 75 × 75 px, room for a name. */
const SMALLEST_TILE_PX2 = 5600;
/** What the server lays the map out for, before the browser measures it. */
const ASSUMED_WIDTH_PX = 1120;

function mapSizeOf(width: number): MapSize {
  const height = width < NARROW_PX ? NARROW_HEIGHT_PX : HEIGHT_PX;
  return { width, height, smallestShare: SMALLEST_TILE_PX2 / (width * height) };
}

/**
 * The map's size, from the width its element has. `isSettled` turns true once the measured layout
 * is on screen, so the map moves only for what the reader does.
 */
export function useMapSize(): {
  ref: RefObject<HTMLDivElement | null>;
  size: MapSize;
  isSettled: boolean;
} {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(ASSUMED_WIDTH_PX);
  const [isSettled, setIsSettled] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setIsSettled(true), 100);
    return () => clearTimeout(timer);
  }, []);

  return { ref, size: mapSizeOf(width), isSettled };
}
