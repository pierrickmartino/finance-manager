'use client';

import Link from 'next/link';
import { catchError, type ErrorInfo } from 'next/error';
import { useTransition } from 'react';
import { LINK_BUTTON_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import type { SectionTransactions } from '@/lib/analytics/section-transactions';
import { digestOf } from '@/lib/error-digest';
import { sectionFrameClass, sectionHeading, type SectionFrame } from './section-frame';
import { SectionTitle, type SectionTitleLevel } from './section-title';

interface SectionErrorBoundaryProps {
  /** The section's name, so the failed section, and its alert, say which it is. */
  name: string;
  /** The Transactions its figures are read from, to read meanwhile. */
  transactions: SectionTransactions;
  /** The loaded section's frame, which it fails in too. */
  frame: SectionFrame;
  /** Its title's level, as the loaded section's: its frame's unless said. */
  heading?: SectionTitleLevel;
}

interface SectionFailureProps extends SectionErrorBoundaryProps {
  error: unknown;
  retry: () => void;
}

/**
 * One section's failure, in its own frame: which section couldn't load, the server log's
 * reference when there is one, a way to try again in place, and its Transactions in the list.
 * While it tries again its button says so and can't be pressed twice.
 */
function SectionFailure({
  name,
  transactions,
  frame,
  heading = sectionHeading(frame),
  error,
  retry,
}: SectionFailureProps) {
  const [isRetrying, startRetry] = useTransition();
  const digest = digestOf(error);
  return (
    <section aria-label={name} aria-busy={isRetrying} className={sectionFrameClass(frame)}>
      <SectionTitle level={heading}>{name}</SectionTitle>
      <div className="flex flex-col gap-1">
        <p role="alert" className="text-sm text-negative">
          Couldn&apos;t load {name}.
        </p>
        {digest && <p className="text-xs text-muted tabular-nums">Reference {digest}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <button
          type="button"
          onClick={() => startRetry(retry)}
          disabled={isRetrying}
          className={SMALL_BUTTON_CLASS}
        >
          {isRetrying ? 'Trying again…' : 'Try again'}
        </button>
        <Link href={transactions.href} className={LINK_BUTTON_CLASS}>
          {transactions.label}
        </Link>
      </div>
    </section>
  );
}

/**
 * Keeps one Analytics section's unexpected failure inside its own frame (`catchError`): it says
 * which section couldn't load and tries again in place, fetching the page's figures anew without
 * reloading it, so every other section, and any open dropdown, stays as it is.
 */
export const SectionErrorBoundary = catchError(
  (props: SectionErrorBoundaryProps, { error, retry }: ErrorInfo) => (
    <SectionFailure {...props} error={error} retry={retry} />
  ),
);
