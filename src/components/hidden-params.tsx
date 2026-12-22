import type { ReactElement } from 'react';

interface HiddenParamsProps {
  /** A page's URL parameters, the defaults already left out. */
  params: URLSearchParams;
  /** The ones the form sets itself, or drops. */
  omit: readonly string[];
}

/** URL parameters as hidden fields of a form, so sending it keeps them. */
export function HiddenParams({ params, omit }: HiddenParamsProps): ReactElement {
  return (
    <>
      {[...params]
        .filter(([name]) => !omit.includes(name))
        .map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
    </>
  );
}
