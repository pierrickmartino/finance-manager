/**
 * Where an opened Transaction morphs from or to (ADR-0012): the Transaction drawer's header on
 * the Transactions list (ADR-0024), the Transaction detail's header, and the header of the
 * detail's loading skeleton.
 */
export type MorphPart = 'drawer' | 'detail' | 'loading';

/**
 * The transition type of a link that morphs a Transaction ("Full page", "← Transactions"): the
 * page behind the header crossfades only in a transition that carries a type (`globals.css`).
 */
export const TRANSACTION_MORPH = ['transaction-morph'];

/**
 * Whether `part` is the element the Transaction morphs with, given, for the loading skeleton,
 * whether another Transaction detail was on screen when it started loading (`fromDetail`: a step
 * through the Transactions list, or a Transfer's counterpart). Each page names one element per
 * Transaction, so a name is never mounted twice.
 *
 * The loading skeleton is named so the drawer's header morphs into it straight away. Reached
 * from another Transaction detail it is not: moving between Transactions has no animation
 * (spec #152), and a named skeleton would pair with the page's header when the page replaces it,
 * and morph.
 */
export function isMorphing(part: MorphPart, fromDetail = false): boolean {
  if (part === 'loading') return !fromDetail;
  return true;
}
