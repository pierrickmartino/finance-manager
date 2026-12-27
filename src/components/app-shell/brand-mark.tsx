import { GuardedLink } from '@/components/unsaved-changes';

/**
 * The brand's mark, leading home: an ink tile with an F over a rule, both in the page's colour.
 * Monochrome: the accent marks selection, focus and a chart's point, never decoration (ADR-0028).
 */
export function BrandMark() {
  return (
    <GuardedLink href="/" aria-label="Finance Manager" className="touch-target shrink-0 rounded-lg">
      <span
        aria-hidden="true"
        className="relative grid h-8 w-8 place-items-center rounded-lg bg-ink pb-0.5 font-display text-lg text-paper after:absolute after:right-2 after:bottom-1.5 after:left-2 after:h-0.5 after:rounded-full after:bg-paper"
      >
        F
      </span>
    </GuardedLink>
  );
}
