'use client';

import Link from 'next/link';
import {
  PAGE_TITLE_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';

interface ErrorPageProps {
  /** What was thrown: an `Error` from a Server Component, possibly anything from a client one. */
  error: unknown;
  /** Renders the failed page again. */
  retry: () => void;
}

/** The server log's identifier for an error from a Server Component, if it has one. */
function digestOf(error: unknown): string | undefined {
  if (!(error instanceof Error) || !('digest' in error)) return undefined;
  return typeof error.digest === 'string' ? error.digest : undefined;
}

/**
 * A page's unexpected failure, inside the app shell so the navigation still works: it says the
 * page couldn't load, gives the server log's reference when there is one, and offers to try
 * again. Worded like an Analytics section's own failure (`SectionErrorBoundary`).
 */
export default function ErrorPage({ error, retry }: ErrorPageProps) {
  const digest = digestOf(error);
  return (
    <section className="flex flex-col gap-4">
      <h1 className={PAGE_TITLE_CLASS}>Something went wrong</h1>
      <p role="alert" className="text-sm text-negative">
        Couldn&apos;t load this page.
      </p>
      {digest && <p className="text-xs text-muted tabular-nums">Reference {digest}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={retry} className={PRIMARY_BUTTON_CLASS}>
          Try again
        </button>
        <Link href="/analytics" className={SECONDARY_BUTTON_CLASS}>
          Go to Analytics
        </Link>
      </div>
    </section>
  );
}
