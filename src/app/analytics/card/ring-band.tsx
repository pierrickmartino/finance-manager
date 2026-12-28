'use client';

import { useId } from 'react';
import { ringArcPath, type RingGeometry } from '@/lib/reporting/ring';
import type { RingPart, RingStretch } from './ring-parts';

/** Radians left between neighbouring slices. */
const SLICE_GAP = 0.012;
/** At or above this share a part is the whole ring, drawn as a circle. */
const WHOLE = 0.999;

/** The width of a part's edge, on the ring and on its swatch, in SVG units. */
export const EDGE_WIDTH = 1.5;

/** The dashes of a part whose sign goes against the total. */
const COUNTER_DASHES = '3 2';

function edgeOf(part: RingPart, { isCounter }: RingStretch) {
  if (isCounter)
    return {
      className: 'stroke-negative',
      strokeWidth: EDGE_WIDTH,
      strokeDasharray: COUNTER_DASHES,
    };
  return part.isUnclassified
    ? { className: 'stroke-warning', strokeWidth: EDGE_WIDTH }
    : { className: '', strokeWidth: 0 };
}

interface RingBandProps {
  parts: RingPart[];
  /** Which stretch it draws: the Period's, or the Comparison period's. */
  of: 'now' | 'then';
  geometry: RingGeometry;
  /** The part pointed at: the others dim. */
  active: string | null;
  onPoint: (key: string, isPointing: boolean) => void;
}

/** One ring: each part that has money over its stretch. */
export function RingBand({ parts, of, geometry, active, onPoint }: RingBandProps) {
  const holeId = useId();
  const centre = geometry.size / 2;
  return (
    <>
      {/* The hole: a whole-ring circle would otherwise fill it. */}
      <mask id={holeId}>
        <rect width={geometry.size} height={geometry.size} fill="white" />
        <circle cx={centre} cy={centre} r={geometry.inner} fill="black" />
      </mask>
      <g mask={`url(#${holeId})`} data-ring={of}>
        {parts.map((part) => {
          const stretch = part[of];
          if (!stretch) return null;
          const edge = edgeOf(part, stretch);
          const common = {
            ...edge,
            className: `transition-opacity ${edge.className}`,
            style: { fill: part.fill },
            opacity: active !== null && active !== part.key ? 0.25 : 1,
            onMouseEnter: () => onPoint(part.key, true),
            onMouseLeave: () => onPoint(part.key, false),
          };
          if (stretch.share >= WHOLE)
            return <circle key={part.key} cx={centre} cy={centre} r={geometry.outer} {...common} />;
          const { start, end } = stretch;
          return (
            <path
              key={part.key}
              d={ringArcPath(start + SLICE_GAP / 2, end - SLICE_GAP / 2, geometry)}
              {...common}
            />
          );
        })}
      </g>
    </>
  );
}
