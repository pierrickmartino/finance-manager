'use client';

import { PageHeader } from '@/components/page-header';
import Link from 'next/link';
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { digestOf } from '@/lib/error-digest';

interface ErrorPageProps {
  /** What was thrown: an `Error` from a Server Component, possibly anything from a client one. */
  error: unknown;
  /** Renders the failed page again. */
  retry: () => void;
}

/**
 * A page's unexpected failure, inside the app shell so the navigation still works: it says the
 * page couldn't load, gives the server log's reference when there is one, and offers to try
 * again. Worded like an Analytics section's own failure (`SectionErrorBoundary`), which names its section.
 */
export default function ErrorPage({ error, retry }: ErrorPageProps) {
  const digest = digestOf(error);
  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="Something went wrong" />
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
