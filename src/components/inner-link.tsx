'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ComponentProps, ReactElement } from 'react';
import { openingPageOf, withOrigin, type DrillOrigin } from '@/lib/reporting/drill-origin';
import { GoLink } from './links';

type InnerLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & { href: string };

/** The page whose figure opened this one, as the URL names it; null when none did. */
export function useOpeningPage(): DrillOrigin | null {
  return openingPageOf(Object.fromEntries(useSearchParams()));
}

/**
 * A link from a page to itself (another tab, another Period, a Transaction over it) or to a list of
 * what it shows: it keeps the way back to the page whose figure opened this one, if one did.
 */
export function InnerLink({ href, ...props }: InnerLinkProps): ReactElement {
  return <Link href={withOrigin(href, useOpeningPage())} {...props} />;
}

/** An `InnerLink` alone on its line, drawn as a `GoLink`. */
export function InnerGoLink({ href, ...props }: InnerLinkProps): ReactElement {
  return <GoLink href={withOrigin(href, useOpeningPage())} {...props} />;
}
