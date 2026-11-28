'use client';

import type { PlotPointer } from './use-plot-pointer';

interface PlotControlProps {
  pointer: PlotPointer;
  /** The plot's accessible name: what it shows, and which keys read it. */
  label: string;
  /** The picked point's figures in one sentence, announced as it is picked; null at rest. */
  announcement: string | null;
}

/**
 * A line chart's plot as one focusable control (docs/design-system.md, "Charts"), shared by
 * the line flow and the Net worth card: the overlay `usePlotPointer` reads the pointer and the
 * keys on, over the drawing and under the picked point's figures, and the polite live region
 * that announces each pick. Drawn inside the box that holds the figures.
 */
export function PlotControl({ pointer, label, announcement }: PlotControlProps) {
  return (
    <>
      <div
        role="group"
        tabIndex={0}
        aria-roledescription="chart"
        aria-label={label}
        className="absolute inset-0 cursor-pointer rounded-md"
        {...pointer.controlProps}
      />
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
