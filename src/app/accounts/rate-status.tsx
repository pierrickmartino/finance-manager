import { StaleRatesNotice } from '@/components/stale-rates-notice';
import type { Formatter } from '@/lib/format';
import type { RateStatus } from '@/server/services/fx';

/** When FX rates were last fetched and the newest ECB rate, in words. Null before any fetch. */
function fetchedWords(status: RateStatus, fmt: Formatter): string | null {
  if (!status.lastFetchedAt) return null;
  const newest = status.latestRateDate
    ? ` · newest ECB rate ${fmt.date(status.latestRateDate)}`
    : '';
  return `FX rates last fetched ${fmt.dateTime(status.lastFetchedAt)}${newest}`;
}

/**
 * The quiet line under the page's total while the FX rates are fresh: when they were fetched.
 * Nothing when they are stale: `RateStatusNotice` says it then, once.
 */
export function RateStatusLine({ status, fmt }: { status: RateStatus; fmt: Formatter }) {
  const words = fetchedWords(status, fmt);
  if (status.staleReason || !words) return null;
  return <p className="text-sm text-muted">{words}</p>;
}

/**
 * What needs attention about the FX rates, and only that: the Stale warning (with when they were
 * last fetched, when they ever were) and a failed last fetch, in plain words with the fetcher's own
 * message folded away. Nothing while the rates are fresh and the last fetch worked.
 */
export function RateStatusNotice({ status, fmt }: { status: RateStatus; fmt: Formatter }) {
  const words = fetchedWords(status, fmt);
  const hasFailed = status.lastError !== null && status.lastAttemptAt !== null;
  if (!status.staleReason && !hasFailed) return null;
  return (
    <section aria-label="FX rate status" className="flex flex-col gap-1 text-sm">
      {/* The warning in the same words as the EUR FX rate Card's; when they were fetched, under it. */}
      {status.staleReason && <StaleRatesNotice reason={status.staleReason} />}
      {status.staleReason && words && <p className="text-muted">{words}</p>}
      {hasFailed && status.lastAttemptAt && (
        <div className="text-warning">
          <p>
            The FX rate fetch of {fmt.dateTime(status.lastAttemptAt)} failed. The next daily fetch
            tries again; until then CHF values use the newest rates stored.
          </p>
          <details className="text-muted">
            <summary className="cursor-pointer">What the fetch reported</summary>
            <p className="font-mono text-xs break-words">{status.lastError}</p>
          </details>
        </div>
      )}
    </section>
  );
}
