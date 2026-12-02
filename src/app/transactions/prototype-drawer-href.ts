/*
 * PROTOTYPE — throwaway. URLs of the Transactions list with a Transaction open in the drawer
 * (`?open=1`) and the drawer variant under review (`?variant=`). See prototype-drawer.tsx.
 */

/** `href` with these params set (a blank value removes it). */
export function withParams(href: string, set: Record<string, string>): string {
  const [path = '', query = ''] = href.split('?');
  const params = new URLSearchParams(query);
  for (const [key, value] of Object.entries(set)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

/** The list at `listHref` (which selects the row) with that row open in the drawer. */
export function drawerOpenHref(listHref: string, variant: string): string {
  return withParams(listHref, { open: '1', variant });
}

/** The list with the drawer closed, the row still selected. */
export function drawerClosedHref(listHref: string, variant: string): string {
  return withParams(listHref, { open: '', variant });
}
