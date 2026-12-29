import type { ReactElement } from 'react';
import {
  backLink,
  openingPageOf,
  originToParams,
  type DrillOrigin,
} from '@/lib/reporting/drill-origin';
import type { UrlParams } from '@/lib/reporting/report-params';
import { BackLink } from './links';

/** The way back to the page whose figure opened this one, as it stood; nothing when none did. */
export function OpeningPageLink({ params }: { params: UrlParams }): ReactElement | null {
  const origin = openingPageOf(params);
  return origin && <BackLink {...backLink(origin)} />;
}

/** Keeps that way back through a form that reads the page again: its parameters, hidden. */
export function OpeningPageFields({ origin }: { origin: DrillOrigin | null }): ReactElement | null {
  if (origin === null) return null;
  return (
    <>
      {[...originToParams(origin)].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}
