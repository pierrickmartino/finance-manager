import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { payeesHref, type PayeesPageLocation } from './location';

/** How long typing rests before the URL takes the filter. */
const REST_MS = 300;

export interface MapFilter {
  query: string;
  /** Filters the map at once; the URL follows when typing rests. */
  type: (query: string) => void;
  /** Puts the filter in the URL now. */
  commit: () => void;
}

/**
 * The map's filter: it acts as it is typed, and is kept in the URL (`?q=`), so the Period, the Add
 * drawer and the edits keep it. A filter the URL takes from elsewhere (a link, the back button)
 * replaces what was typed.
 */
export function useMapFilter(location: PayeesPageLocation): MapFilter {
  const router = useRouter();
  const { payeeId, query: inUrl, period } = location;
  const [query, setQuery] = useState(inUrl);
  /** The last filter this put in the URL: its arrival says nothing new. */
  const [sent, setSent] = useState(inUrl);
  const [seen, setSeen] = useState(inUrl);
  if (seen !== inUrl) {
    setSeen(inUrl);
    if (inUrl !== sent) {
      setQuery(inUrl);
      setSent(inUrl);
    }
  }

  const commit = useCallback(() => {
    if (query === sent) return;
    setSent(query);
    router.replace(payeesHref({ payeeId, query, period }), { scroll: false });
  }, [payeeId, period, query, router, sent]);

  useEffect(() => {
    const timer = setTimeout(commit, REST_MS);
    return () => clearTimeout(timer);
  }, [commit]);

  return { query, type: setQuery, commit };
}
