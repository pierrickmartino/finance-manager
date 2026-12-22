/*
 * Account kinds and Import formats, with their labels. No schema library here: client
 * components import these, so they must not pull zod into the browser bundle.
 */

export const ACCOUNT_KINDS = ['current', 'savings', '3a', 'loan', 'credit_card'] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export function isAccountKind(value: unknown): value is AccountKind {
  return (ACCOUNT_KINDS as readonly unknown[]).includes(value);
}

/**
 * The Accounts page's account kind filter: whether an Account of `kind` passes it. No kinds
 * (null or empty) lets every kind through.
 */
export function matchesKinds(
  kind: AccountKind,
  kinds: readonly AccountKind[] | null | undefined,
): boolean {
  return !kinds || kinds.length === 0 || kinds.includes(kind);
}

/** The Import formats an Account can be bound to (ADR-0003). */
export const IMPORT_FORMATS = ['camt053', 'ubs_csv', 'ofx', 'viseca_csv', 'cler_csv'] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  current: 'Current',
  savings: 'Savings',
  '3a': '3a',
  loan: 'Loan',
  credit_card: 'Credit card',
};

export const IMPORT_FORMAT_LABELS: Record<ImportFormat, string> = {
  camt053: 'BCGE CAMT.053',
  ubs_csv: 'UBS CSV',
  ofx: 'Crédit Agricole OFX',
  viseca_csv: 'Viseca CSV',
  cler_csv: 'Cler CSV',
};
