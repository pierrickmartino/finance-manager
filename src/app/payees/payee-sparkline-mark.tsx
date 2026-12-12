import { payeeSparkline, type PayeeSparklineInterval } from './payee-sparkline';

const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
  vectorEffect: 'non-scaling-stroke',
} as const;

/**
 * The latest point's fill: solid in the line's colour for a complete Interval; hollow while the
 * Interval runs, taking the tile's fill (`ink` when selected, `surface`, `sunken` on hover).
 */
function lastPointFill(isToDate: boolean, isActive: boolean): string {
  if (!isToDate) return 'bg-current';
  return isActive ? 'bg-ink' : 'bg-surface group-hover:bg-sunken';
}

interface PayeeSparklineMarkProps {
  intervals: readonly PayeeSparklineInterval[];
  /** The tile is selected (an `ink` fill): a hollow point takes the tile's fill. */
  isActive: boolean;
}

/**
 * A Payee's sparkline across the foot of its tile in the Payees list (ticket #355): its net per Interval,
 * money out upward, scaled to its own largest Interval, over a faint `rule` zero line. Neutral ink: it
 * takes the tile's text colour, never `negative`, so it reads on a selected tile too. The Interval
 * to date is a dashed last segment ending in a hollow point. Hidden from assistive technology:
 * the tile is described by its Intervals as text (`payeeSparklineText`).
 */
export function PayeeSparklineMark({ intervals, isActive }: PayeeSparklineMarkProps) {
  const shape = payeeSparkline(intervals);
  if (!shape) return null;
  return (
    <span
      aria-hidden
      data-sparkline
      className={`relative block h-7 w-full ${isActive ? '' : 'text-ink-soft'}`}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
      >
        <line
          x1={0}
          x2={100}
          y1={shape.zeroY}
          y2={shape.zeroY}
          className="stroke-rule"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        {shape.solid && <path d={shape.solid} {...STROKE} />}
        {shape.partial && <path d={shape.partial} {...STROKE} strokeDasharray="2 2" />}
      </svg>
      <span
        className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-current ${lastPointFill(
          shape.last.isToDate,
          isActive,
        )}`}
        style={{ left: `${shape.last.x}%`, top: `${shape.last.y}%` }}
      />
    </span>
  );
}
