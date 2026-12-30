import { z } from 'zod';
import {
  ACCOUNT_KINDS,
  IMPORT_FORMATS,
  type AccountKind,
  type ImportFormat,
} from '@/lib/accounts/kinds';

export {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_KINDS,
  IMPORT_FORMAT_LABELS,
  IMPORT_FORMATS,
  isAccountKind,
  matchesKinds,
  type AccountKind,
  type ImportFormat,
} from '@/lib/accounts/kinds';

const MAX_NAME_LENGTH = 100;
const IBAN_PATTERN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
const IBAN_SHAPE_ERROR =
  'An IBAN is two letters, two check digits, then 11 to 30 letters or digits';
const IBAN_CHECKSUM_ERROR = "This IBAN's check digits don't match: look for a mistyped character";
const IBAN_CHECKSUM_MODULUS = 97n;
const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

/** IBANs are stored without spaces, in upper case. */
export function normalizeIban(iban: string): string {
  return iban.replace(/\s+/g, '').toUpperCase();
}

/** ISO 13616: the rearranged IBAN, read as a number with A=10 … Z=35, is 1 modulo 97. */
export function isValidIban(iban: string): boolean {
  if (!IBAN_PATTERN.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const digits = [...rearranged].map((char) => parseInt(char, 36).toString()).join('');
  return BigInt(digits) % IBAN_CHECKSUM_MODULUS === 1n;
}

/** Optional text field: absent, null or blank all mean "none" (null). */
function blankToNull<S extends z.ZodType>(schema: S) {
  return z.preprocess(
    (value) =>
      value === undefined || (typeof value === 'string' && value.trim() === '') ? null : value,
    schema.nullable(),
  );
}

const accountFields = z.object({
  bankId: z.uuid({ error: 'Bank is required' }),
  name: z
    .string()
    .trim()
    .min(1, 'Account name is required')
    .max(MAX_NAME_LENGTH, `Account name must be at most ${MAX_NAME_LENGTH} characters`),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .refine((code) => CURRENCIES.has(code), 'Unknown Currency'),
  iban: blankToNull(
    z
      .string()
      .transform(normalizeIban)
      .refine((iban) => IBAN_PATTERN.test(iban), { error: IBAN_SHAPE_ERROR, abort: true })
      .refine(isValidIban, IBAN_CHECKSUM_ERROR),
  ),
  kind: z.enum(ACCOUNT_KINDS, { error: 'Unknown Account kind' }),
  importFormat: blankToNull(z.enum(IMPORT_FORMATS, { error: 'Unknown Import format' })),
  openingBalanceMinor: z.int({
    error: 'Opening balance must be a whole number of minor units',
  }),
  openingDate: blankToNull(z.iso.date({ error: 'Opening date must be a date (YYYY-MM-DD)' })),
  holderId: blankToNull(z.uuid({ error: 'Unknown Holder' })),
  isDormant: z.boolean().default(false),
});

export const accountInput = accountFields
  .refine(({ kind, holderId }) => holderId === null || kind === '3a', {
    error: 'Only a 3a Account can have a Holder',
    path: ['holderId'],
  })
  .refine(({ isDormant, importFormat }) => !isDormant || importFormat !== null, {
    error: 'Only an Account with an Import format can be Dormant',
    path: ['isDormant'],
  });

/**
 * What creating or editing an Account takes. Amounts are integer minor units (ADR-0002).
 * Blank or missing optional fields mean "none".
 */
export interface AccountInput {
  bankId: string;
  name: string;
  currency: string;
  iban?: string | null;
  kind: AccountKind;
  importFormat?: ImportFormat | '' | null;
  openingBalanceMinor: number;
  openingDate?: string | null;
  /** The Holder's id; only a 3a Account can have one (ADR-0048). */
  holderId?: string | null;
  /** Dormant (GLOSSARY); only an Account with an Import format can be. False when missing. */
  isDormant?: boolean;
}

export type ValidAccountInput = z.output<typeof accountInput>;
