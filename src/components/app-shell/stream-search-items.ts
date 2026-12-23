import 'server-only';
import type { SearchItem } from '@/lib/search/items';
import { getServiceContext } from '@/server/app-context';
import { listSearchItems } from '@/server/services/search';

/** The items as the server renders them: still being read when the bar hydrates. */
export type ServedSearchItems = Promise<readonly SearchItem[]>;

/**
 * The names the breadcrumbs and the search need, streamed in as the bell's items are: started
 * here, not awaited, so the page never waits on them. A server action that refreshes the page
 * refreshes them too.
 */
export function streamSearchItems(): ServedSearchItems {
  return getServiceContext().then(listSearchItems);
}
