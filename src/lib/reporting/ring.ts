import {
  toDonutSlices,
  type ChartSource,
  type DonutOptions,
  type DonutSlice,
  type FoldedPart,
} from './chart-data';

/**
 * The ring a Donut Card draws (ADR-0009): its parts as slices, largest first and
 * clockwise from the top, each a step of the ramp, `ramp-1` first (light through deep);
 * "Other" comes after them in a neutral grey, and what is still Unclassified, when the ring sets
 * it apart, last of all in the warning colour. Sized by magnitude, labelled with the signed value.
 */

/**
 * How many parts the ring names, one flat step of the ramp each (ADR-0036): the ramp has five, so
 * no two named parts share a step or a translucent repeat of one; the rest fold into "Other".
 */
export const RING_TONES = 5;

export interface RingSlice {
  label: string;
  /** Signed, in minor units: a refund in an expense breakdown stays negative. */
  value: number;
  /** Of the whole, by magnitude (0–1). */
  share: number;
  href: string | null;
  isOther: boolean;
  /** What is still Unclassified (GLOSSARY): drawn last, in the warning colour. */
  isUnclassified: boolean;
  /** On "Other" alone: the parts it folds, largest first by magnitude. */
  folded?: FoldedPart[];
  /** Its sign goes against the whole's: a refund among expenses, a fee among income. */
  isCounter: boolean;
  /** Its place on the ring's tones, 0 (`ramp-1`) for the largest; unused for "Other" and Unclassified. */
  tone: number;
  /** Radians, clockwise from the top. */
  start: number;
  end: number;
}

const TURN = Math.PI * 2;

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

type RingPart = Pick<
  RingSlice,
  'label' | 'value' | 'share' | 'href' | 'isOther' | 'isUnclassified' | 'folded'
>;

/** The order of the ring's kinds of part: the Categories, then "Other", then Unclassified. */
const RING_ORDER = { category: 0, other: 1, unclassified: 2 } as const;

const ringOrderOf = (slice: DonutSlice): number => {
  if (slice.isUnclassified) return RING_ORDER.unclassified;
  return slice.isOther ? RING_ORDER.other : RING_ORDER.category;
};

/**
 * Each part of the whole, in its place on the ring: the Categories largest first, then "Other",
 * then Unclassified; each with its share of every part's magnitude, Unclassified's included.
 */
export function shareParts(data: ChartSource, options: DonutOptions = {}): RingPart[] {
  const slices = toDonutSlices(data, options);
  const whole = sum(slices.map((slice) => slice.value));
  return [...slices]
    .sort((a, b) => ringOrderOf(a) - ringOrderOf(b) || b.value - a.value)
    .map((slice) => ({
      label: slice.label,
      value: slice.signedValue,
      share: whole === 0 ? 0 : slice.value / whole,
      href: slice.href,
      isOther: slice.isOther,
      isUnclassified: slice.isUnclassified,
      ...(slice.folded && { folded: slice.folded }),
    }));
}

/** Where each share of a whole turn starts and ends, one after the other, clockwise from the top. */
export function turnArcs(shares: number[]): { start: number; end: number }[] {
  return shares.map((share, i) => {
    const start = shares.slice(0, i).reduce((angle, earlier) => angle + earlier * TURN, 0);
    return { start, end: start + share * TURN };
  });
}

export function ringSlices(data: ChartSource, options: DonutOptions = {}): RingSlice[] {
  const ordered = shareParts(data, { namedParts: RING_TONES, ...options });
  const wholeSign = Math.sign(data.total ?? ordered.reduce((sum, part) => sum + part.value, 0));
  const arcs = turnArcs(ordered.map(({ share }) => share));
  return ordered.map((part, i) => ({
    ...part,
    isCounter: wholeSign !== 0 && Math.sign(part.value) === -wholeSign,
    tone: Math.min(i, RING_TONES - 1),
    ...arcs[i]!,
  }));
}

export interface RingGeometry {
  /** The square the ring sits in, in SVG units. */
  size: number;
  outer: number;
  inner: number;
}

/**
 * One slice as a closed SVG path: along the outer edge, in to the inner edge, and back. The
 * numbers print with two decimals, so the path the server renders is the one the browser
 * hydrates (their trigonometry can differ in the last digits).
 */
export function ringArcPath(start: number, end: number, ring: RingGeometry): string {
  const centre = ring.size / 2;
  const point = (radius: number, angle: number) =>
    `${(centre + radius * Math.sin(angle)).toFixed(2)},${(centre - radius * Math.cos(angle)).toFixed(2)}`;
  const large = end - start > Math.PI ? 1 : 0;
  return [
    `M${point(ring.outer, start)}`,
    `A${ring.outer},${ring.outer} 0 ${large} 1 ${point(ring.outer, end)}`,
    `L${point(ring.inner, end)}`,
    `A${ring.inner},${ring.inner} 0 ${large} 0 ${point(ring.inner, start)}`,
    'Z',
  ].join(' ');
}
