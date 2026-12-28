import type { RingSlice } from '@/lib/reporting/ring';
import { Amount } from './amount';

interface UnclassifiedNoteProps {
  slices: RingSlice[];
  /** The Unclassified money the ring leaves out, positive, and which way it went. */
  leftOut: { value: number; direction: 'in' | 'out' };
  /** Its amounts are booked negative, and shown positive as its ring's are. */
  isOutflow?: boolean;
}

/**
 * Under a ring by Category: how much of its total is still Unclassified, so the total reconciles
 * with the Profit and loss's, and how much Unclassified money went the other way, never netted
 * (ADR-0047). Nothing when there is neither.
 */
export function UnclassifiedNote({ slices, leftOut, isOutflow = false }: UnclassifiedNoteProps) {
  const unclassified = slices.find((slice) => slice.isUnclassified && slice.value !== 0);
  if (!unclassified && leftOut.value <= 0) return null;
  return (
    <p className="text-xs text-muted">
      {unclassified && (
        <>
          Includes <Amount value={isOutflow ? -unclassified.value : unclassified.value} /> still
          Unclassified.{' '}
        </>
      )}
      {leftOut.value > 0 && (
        <>
          Leaves out <Amount value={leftOut.value} /> of Unclassified money {leftOut.direction}.
        </>
      )}
    </p>
  );
}
