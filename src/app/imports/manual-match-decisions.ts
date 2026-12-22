import type {
  ManualMatchDecision,
  ManualMatchDecisions,
  PreviewEntry,
} from '@/server/services/imports';

/** Form field name prefix of a row's Link, Add as new or Skip choice; the Fingerprint follows. */
export const MANUAL_MATCH_FIELD_PREFIX = 'manualMatch:';

/** A Link choice's field value is this prefix and the id of the Manual transaction. */
const LINK_PREFIX = 'link:';

export const ADD_AS_NEW = 'add';
export const SKIP_ROW = 'skip';

/** The field value that links a row to that Manual transaction. */
export const linkValue = (transactionId: string): string => `${LINK_PREFIX}${transactionId}`;

export const isLinkValue = (value: string): boolean => value.startsWith(LINK_PREFIX);

/**
 * The Link choice, by Fingerprint, of each row still without a choice that has a Manual match on
 * its own date. Each Manual transaction goes to one row at most, those already linked included.
 */
export function linkSameDateMatches(
  entries: readonly Pick<PreviewEntry, 'fingerprint' | 'bookingDate' | 'manualMatches'>[],
  choices: Readonly<Record<string, string>>,
): Record<string, string> {
  const taken = new Set(Object.values(choices).filter(isLinkValue));
  const links: Record<string, string> = {};
  for (const { fingerprint, bookingDate, manualMatches } of entries) {
    if (choices[fingerprint] !== undefined) continue;
    const link = manualMatches
      .filter((match) => match.bookingDate === bookingDate)
      .map((match) => linkValue(match.id))
      .find((value) => !taken.has(value));
    if (link === undefined) continue;
    taken.add(link);
    links[fingerprint] = link;
  }
  return links;
}

/**
 * Reads the choices the commit form submits. A row with no choice, or an unknown one, is left out:
 * the commit is then refused, so nothing is dropped or doubled by default.
 */
export function readManualMatchDecisions(formData: FormData): ManualMatchDecisions {
  return Object.fromEntries(
    [...formData.entries()].flatMap(([name, value]): [string, ManualMatchDecision][] => {
      if (!name.startsWith(MANUAL_MATCH_FIELD_PREFIX) || typeof value !== 'string') return [];
      const fingerprint = name.slice(MANUAL_MATCH_FIELD_PREFIX.length);
      if (value === ADD_AS_NEW || value === SKIP_ROW) return [[fingerprint, value]];
      if (!isLinkValue(value)) return [];
      return [[fingerprint, { link: value.slice(LINK_PREFIX.length) }]];
    }),
  );
}
