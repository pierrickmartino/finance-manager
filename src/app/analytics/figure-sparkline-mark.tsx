import { SparklineDot, SparklineSvg } from '@/components/sparkline-mark';
import { figureSparkline, type FigureSparklineInput } from '@/lib/analytics/figure-sparkline';

/**
 * Where the sparkline stands: at a Key figure tile's foot, or inline in a Profit and loss row,
 * one line of text high so the ledger's rows keep their rhythm.
 */
export type FigureSparklineSize = 'tile' | 'row';

interface FigureSparklineMarkProps {
  points: readonly FigureSparklineInput[];
  size?: FigureSparklineSize;
}

/**
 * A Key figure's sparkline, drawn as the overview's headline trend but curving smoothly through
 * its points, scaled to its own low and high. A partial current interval is a dashed last
 * segment to a hollow dot, and a Period's first interval cut short a dashed first segment
 * (ADR-0016). In a Profit and loss row it is one line of text high.
 * Hidden from assistive technology: the tile says every value it carries as text.
 */
export function FigureSparklineMark({ points, size = 'tile' }: FigureSparklineMarkProps) {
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
  return (
    // At the tile's foot, so the sparklines of a row line up whatever stands above them.
    <div aria-hidden data-sparkline className="mt-auto pt-3">
      <div className="relative mr-1.5 h-10 min-w-0">{drawing}</div>
    </div>
  );
}
