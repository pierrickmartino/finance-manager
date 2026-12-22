import type { ReactNode } from 'react';
import { WARNING_NOTICE_CLASS } from './surface';

interface StaleRatesNoticeProps {
  /** Why the FX rates are Stale, as the FX rate status gives it. */
  reason: string;
  /** A line of warning text rather than a boxed notice, where another place already warns. */
  isQuiet?: boolean;
  className?: string;
  /** Said after it: where to go about it (the EUR FX rate Card's link to Accounts). */
  children?: ReactNode;
}

/**
 * That the FX rates are Stale and why, in the same words wherever it shows (the Accounts page, the
 * EUR FX rate Card). A standing state, not an event: a status, announced when it changes, not on
 * every load.
 */
export function StaleRatesNotice({
  reason,
  isQuiet = false,
  className = '',
  children,
}: StaleRatesNoticeProps) {
  return (
    <p
      role="status"
      className={`${isQuiet ? 'text-warning' : WARNING_NOTICE_CLASS} ${className}`.trim()}
    >
      FX rates are stale: {reason}. CHF values may be out of date.
      {children && <> {children}</>}
    </p>
  );
}
