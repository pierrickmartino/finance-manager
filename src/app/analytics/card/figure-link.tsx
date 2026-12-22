import Link from 'next/link';
import type { ReactNode } from 'react';

const UNDERLINE = 'underline decoration-dotted decoration-ink-soft underline-offset-4';

/**
 * A figure that opens its Drill-down: a permanent dotted `ink-soft` underline says it can be
 * opened, turning solid in the figure's own colour on hover. Shared with the links that write
 * their own `Link` (the Profit and loss statement), so every drill-down figure reads the same.
 */
export const FIGURE_LINK_CLASS = `touch-target ${UNDERLINE} hover:decoration-solid hover:decoration-current`;

/**
 * The same underline for a figure inside a wider link (a row that is one link), which wears `group`:
 * hovering anywhere on it turns the underline solid.
 */
export const FIGURE_UNDERLINE_IN_GROUP_CLASS = `${UNDERLINE} group-hover:decoration-solid group-hover:decoration-current`;

interface FigureLinkProps {
  /** The figure's Drill-down; without one the figure is plain text. */
  href: string | null;
  className?: string;
  children: ReactNode;
}

/** A reported figure that opens its Drill-down (GLOSSARY), with the dotted underline of `FIGURE_LINK_CLASS`. */
export function FigureLink({ href, className = '', children }: FigureLinkProps) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <Link href={href} className={`${className} ${FIGURE_LINK_CLASS}`}>
      {children}
    </Link>
  );
}
