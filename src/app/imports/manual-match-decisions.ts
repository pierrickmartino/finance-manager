import type { ManualMatchDecision, ManualMatchDecisions } from '@/server/services/imports';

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
