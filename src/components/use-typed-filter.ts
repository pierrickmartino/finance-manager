import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useEffectEvent, useState } from 'react';

/** How long typing rests before the URL takes the filter. */
const REST_MS = 300;

export interface TypedFilter {
  query: string;
  /** Filters at once what is on screen; the URL follows when typing rests. */
  type: (query: string) => void;
  /** Puts the filter in the URL now. */
  commit: () => void;
}

/**
 * A list's filter: it acts as it is typed, and is kept in the URL (`?q=`), so the Period, the Add
 * drawer and the edits keep it. A filter the URL takes from elsewhere (a link, the back button)
 * replaces what was typed, and so does one that leaves it out: the box never shows a filter the
 * list is not under. Links beside the box take `query`, not the URL's, to keep what was just typed.
 * `hrefOf` is the page under a filter, the rest of its location kept.
 */
export function useTypedFilter(inUrl: string, hrefOf: (query: string) => string): TypedFilter {
  const router = useRouter();
  const [query, setQuery] = useState(inUrl);
  /** The last filter this put in the URL: its arrival says nothing new. */
  const [sent, setSent] = useState(inUrl);
  const location = useSearchParams().toString();
  const [seen, setSeen] = useState(location);
  if (seen !== location) {
    setSeen(location);
    if (inUrl !== sent) {
      setQuery(inUrl);
      setSent(inUrl);
    }
  }

  const commit = () => {
    if (query === sent) return;
    setSent(query);
    router.replace(hrefOf(query), { scroll: false });
  };
  const onRest = useEffectEvent(commit);

  useEffect(() => {
    const timer = setTimeout(() => onRest(), REST_MS);
    return () => clearTimeout(timer);
  }, [query]);

  return { query, type: setQuery, commit };
}
