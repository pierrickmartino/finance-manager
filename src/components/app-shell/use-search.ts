'use client';

import { useEffect, useState } from 'react';
import { hasPreview, type SearchItem } from '@/lib/search/items';
import type { ServedSearchItems } from './stream-search-items';
import type { TransactionSearchResponse } from '@/app/api/search/route';
import type { TransactionHits } from '@/server/services/search';

const NO_ITEMS: readonly SearchItem[] = [];

/**
 * The served items, none until they arrive. Not `use`: suspending would close the search, and lose
 * what is typed, when they do.
 */
export function useServedItems(served: ServedSearchItems): readonly SearchItem[] {
  const [items, setItems] = useState(NO_ITEMS);
  useEffect(() => {
    let isCurrent = true;
    served.then(
      (arrived) => {
        if (isCurrent) setItems(arrived);
      },
      // The rest of the search works without them; the page's own error handling reports the cause.
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [served]);
  return items;
}

/** Long enough that a word typed at speed, or a list run through with the arrows, asks once. */
const PAUSE_MS = 150;

/** What a URL answered last; `isFailed` when it could not be read. */
interface Answer<T> {
  url: string;
  data: T | null;
}

export interface Fetched<T> {
  /** The latest answer: the previous one while a newer is on its way, null before the first. */
  data: T | null;
  isPending: boolean;
  isFailed: boolean;
}

/** Reads `url` once it has stood still, dropping answers it no longer waits for; null reads none. */
function useFetched<T>(url: string | null): Fetched<T> {
  const [answer, setAnswer] = useState<Answer<T> | null>(null);
  useEffect(() => {
    if (url === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        setAnswer({ url, data: response.ok ? ((await response.json()) as T) : null });
      } catch {
        // Aborted: a newer question replaced this one. Anything else is said to the reader.
        if (!controller.signal.aborted) setAnswer({ url, data: null });
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url]);

  if (url === null) return { data: null, isPending: false, isFailed: false };
  const isPending = answer?.url !== url;
  return { data: answer?.data ?? null, isPending, isFailed: !isPending && answer.data === null };
}

/** The newest Transactions matching what is typed; none for a blank query. */
export function useTransactionSearch(query: string): Fetched<TransactionSearchResponse> {
  const text = query.trim();
  return useFetched(text === '' ? null : `/api/search?${new URLSearchParams({ q: text })}`);
}

/** An item's newest Transactions, when its kind has any of its own. */
export function useItemPreview(item: SearchItem | undefined): Fetched<TransactionHits> {
  const params = item && hasPreview(item.kind) ? { kind: item.kind, id: item.id } : null;
  return useFetched(params && `/api/search/preview?${new URLSearchParams(params)}`);
}
