import type { ReactElement } from 'react';

/** How the Tax file reads the household's data, at the page's foot. */
export function PageNotes({ hasNotCounted }: { hasNotCounted: boolean }): ReactElement {
  return (
    <div className="flex max-w-3xl flex-col gap-1 text-xs text-muted">
      <p>
        Interest is counted as booked, which may be net of withholding tax. The gross amount is on
        the bank certificate.
      </p>
      {hasNotCounted && (
        <p>
          Not counted is other money that came into a 3a Account, such as interest. A payment from
          an Account of yours counts once it is linked as a Transfer: open its Transaction to link
          it.
        </p>
      )}
      <p>
        A private worksheet for your tax return. It calculates no tax and does not say what is
        deductible.
      </p>
    </div>
  );
}
