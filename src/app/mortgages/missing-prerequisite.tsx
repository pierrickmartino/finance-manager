import Link from 'next/link';
import type { ReactNode } from 'react';
import { INFO_NOTICE_CLASS } from '@/components/surface';

interface MissingPrerequisiteProps {
  /** The prerequisite's own Add drawer: `/mortgages?add=real-estate`. */
  href: string;
  /** The link's words, naming what to add: "Add Real Estate". */
  action: string;
  /** What is missing, and why the item needs it. */
  children: ReactNode;
}

/**
 * In an Add drawer, in place of the form while the item's prerequisite is missing (ADR-0046): says
 * what is missing and links to the prerequisite's own Add drawer. The drawer's footer then offers
 * only Cancel.
 */
export function MissingPrerequisite({ href, action, children }: MissingPrerequisiteProps) {
  return (
    <p className={INFO_NOTICE_CLASS}>
      {children}{' '}
      <Link href={href} className="font-medium text-ink underline hover:no-underline">
        {action}
      </Link>
    </p>
  );
}
