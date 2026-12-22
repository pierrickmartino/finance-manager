import { z } from 'zod';

/** What Pension assets and Life policies share: a name, a Holder, and a value entered by hand. */

/** What is read of either on a date, beside its own fields. */
export interface HeldValue {
  holderName: string;
  /** The latest value on or before the date, in CHF minor units; zero before the first. */
  valueMinor: number;
  /** When that value was dated; null before the first. */
  valueDate: string | null;
  /** The latest value on or before the date is zero: it was closed. */
  isClosed: boolean;
}

/**
 * The columns of a `HeldValue`, from the holder `h` and the latest value `v`: zero and no date
 * before the first, closed at a zero one.
 */
export const HELD_VALUE_COLUMNS = `h.name AS "holderName",
         COALESCE(v.amount_minor, 0)::bigint AS "valueMinor",
         v.date AS "valueDate",
         COALESCE(v.amount_minor = 0, false) AS "isClosed"`;

const MAX_NAME_LENGTH = 100;

/** The name and Holder typed for either, `label` being its glossary name: "Life policy". */
export const heldFields = (label: string) => ({
  name: z
    .string()
    .trim()
    .min(1, `${label} name is required`)
    .max(MAX_NAME_LENGTH, `${label} name must be at most ${MAX_NAME_LENGTH} characters`),
  holderId: z.string({ error: 'Holder is required' }).min(1, 'Holder is required'),
});
