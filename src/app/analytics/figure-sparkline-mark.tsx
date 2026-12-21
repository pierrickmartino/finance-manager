import { SparklineDot, SparklineSvg } from '@/components/sparkline-mark';
import { figureSparkline, type FigureSparklineInput } from '@/lib/analytics/figure-sparkline';

/**
 * Where the sparkline stands: at a Key figure tile's foot, or inline in a Profit and loss row,
 * one line of text high so the ledger's rows keep their rhythm.
 */
export type FigureSparklineSize = 'tile' | 'row';

interface FigureSparklineMarkProps {
  /** Each interval's value, and its name ("Dec 2025") where the ends are written under it. */
  points: readonly (FigureSparklineInput & { label?: string })[];
  size?: FigureSparklineSize;
  /**
   * The words under a tile's line, at its start and end; by default its first and last points'
   * names. Net worth, a balance at moments, ends on "Today", as its caption says.
   */
  ends?: readonly [start: string, end: string];
}

/**
 * A Key figure's sparkline, drawn as the overview's headline trend but curving smoothly through
 * its points, scaled to its own low and high. A partial current interval is a dashed last
 * segment to a hollow dot, and a Period's first interval cut short a dashed first segment
 * (ADR-0016). At a tile's foot its first and last interval are named under it; in a Profit and
 * loss row it is one line of text high, the statement's header naming its Period.
 * With no settled interval (a Period under a month), nothing is drawn: a line between two partial
 * intervals of different lengths would rise or fall for their lengths alone (ADR-0047).
 * Hidden from assistive technology: the tile says every value it carries as text.
 */
export function FigureSparklineMark({ points, size = 'tile', ends }: FigureSparklineMarkProps) {
  if (points.every((point) => point.isPartial)) return null;
  const shape = figureSparkline(points, { isSmooth: true });
  if (!shape) return null;
  const drawing = (
    <>
      <SparklineSvg area={shape.area} line={shape.solid} partial={shape.partial} />
      <SparklineDot {...shape.last} />
    </>
  );
  if (size === 'row') {
    // The text's line height, its dot's overhang taken by the row's own padding.
    return (
      <div aria-hidden data-sparkline className="relative h-5 w-24">
        {drawing}
      </div>
    );
  }
  const [start, end] = ends ?? [points[0]?.label, points.at(-1)?.label];
  return (
    // At the tile's foot, so the sparklines of a row line up whatever stands above them, its
    // first and last interval under it, as a chart's ends are (a caption of "Today" says when
    // the figure stands, not what the line spans).
    <div aria-hidden data-sparkline className="mt-auto pt-3">
      <div className="relative mr-1.5 h-10 min-w-0">{drawing}</div>
      {start && end && points.length > 1 && (
        <div className="mt-1 mr-1.5 flex justify-between text-xs text-muted tabular-nums">
          <span>{start}</span>
          <span>{end}</span>
        </div>
      )}
    </div>
  );
}
