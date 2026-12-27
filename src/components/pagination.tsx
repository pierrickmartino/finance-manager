import Link from 'next/link';
import type { ReactElement } from 'react';
import { pageNumbers } from '@/lib/page-numbers';
import { Icon, type IconName } from './app-shell/icon';
import { GHOST_BUTTON_CLASS } from './surface';

interface PaginationProps {
  /** The page shown, from 1. */
  page: number;
  pageCount: number;
  hrefOf: (page: number) => string;
}

/** Numbered pages, with Previous and Next as arrows either side, under a list; none for one page. */
export function Pagination({ page, pageCount, hrefOf }: PaginationProps): ReactElement | null {
  if (pageCount <= 1) return null;
  return (
    <nav
      aria-label="Pages"
      className="flex flex-wrap items-center justify-center gap-1 text-sm pointer-coarse:gap-0"
    >
      <PageStep href={page > 1 ? hrefOf(page - 1) : null} label="Previous" icon="collapse" />
      {pageNumbers(page, pageCount).map((number, index) =>
        number === 'gap' ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-faint">
            …
          </span>
        ) : (
          <Link
            key={number}
            href={hrefOf(number)}
            aria-label={`Page ${number}`}
            aria-current={number === page ? 'page' : undefined}
            className={`grid min-w-8 place-items-center rounded-md px-2 py-1 tabular-nums pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${
              number === page
                ? 'bg-accent-tint font-medium text-accent-ink'
                : 'text-ink-soft hover:bg-sunken hover:text-ink'
            }`}
          >
            {number}
          </Link>
        ),
      )}
      <PageStep href={page < pageCount ? hrefOf(page + 1) : null} label="Next" icon="expand" />
    </nav>
  );
}

const STEP_CLASS = `${GHOST_BUTTON_CLASS} pointer-coarse:min-h-11 pointer-coarse:min-w-11`;

interface PageStepProps {
  href: string | null;
  label: string;
  icon: IconName;
}

/** Previous or Next: a link while there is a page that way, faint at an end. */
function PageStep({ href, label, icon }: PageStepProps) {
  return href ? (
    <Link href={href} aria-label={label} className={STEP_CLASS}>
      <Icon name={icon} className="size-4" />
    </Link>
  ) : (
    <span aria-hidden="true" className={`${STEP_CLASS} text-faint`}>
      <Icon name={icon} className="size-4" />
    </span>
  );
}
