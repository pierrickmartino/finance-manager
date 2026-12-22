import { z } from 'zod';
import { CATEGORY_GROUP_TYPES } from '../categories/model';
import { BASE_CURRENCY } from '../fx/constants';
import { REPORTED_PAYEE_ID } from './line-payee';
import { IS_SPLIT, splitLineExists } from './split-guard';

/**
 * The Transaction list's filters (spec story 67). Every filter is optional and blank strings
 * mean "no filter", as an empty GET form submits them. Filters combine with AND.
 *
 * To add a filter: add its field to
 * `transactionFilterFields` and one `where(...)` line to `buildConditions`.
 */

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

export const TRANSACTION_STATUSES = ['imported', 'manual'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

const MAX_TEXT_LENGTH = 200;
const MAX_DESCRIPTION_KEY_LENGTH = 2000;

/**
 * SQL condition (alias `t`) for an Unclassified Transaction: no Category and not a Transfer,
 * and, when split (classified by its Split lines, ADR-0004), a line with neither a Category
 * nor a Transfer, as unlinking leaves one (ADR-0005).
 * The filter, the Unclassified groups and the progress figure all use it.
 */
export const UNCLASSIFIED_CONDITION = `t.category_id IS NULL AND t.transfer_id IS NULL
  AND (NOT ${IS_SPLIT}
    OR ${splitLineExists('sl.category_id IS NULL AND sl.transfer_id IS NULL')})`;

/**
 * `only`: Transactions with a Transfer side, themselves or through a Split line (ADR-0005).
 * `exclude`: Transactions that are not themselves a Transfer side; a split Transaction with a
 * Transfer line stays, since its other lines are income or expense. The Tag filter then matches
 * only the parts that are not Transfer sides, the ones a Tag total counts.
 */
export const TRANSFER_FILTERS = ['only', 'exclude'] as const;
export type TransferFilter = (typeof TRANSFER_FILTERS)[number];

export const FX_RATE_FILTERS = ['missing'] as const;

/** Money in (a positive amount) or money out (a negative one). */
export const DIRECTIONS = ['in', 'out'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** An amount's size, in minor units: the amount without its sign. */
const size = z
  .number()
  .int({ error: 'Amounts must be amounts' })
  .min(0, 'Amounts must be 0 or more');

/** A filter field that is absent when blank (empty or only spaces). */
function optional<S extends z.ZodType>(schema: S) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional(),
  );
}

/** Escapes LIKE wildcards so the term matches literally. */
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

const transactionFilterFields = {
  /** Booking date range, both ends inclusive. */
  from: optional(z.iso.date({ error: 'From must be a date (YYYY-MM-DD)' })),
  to: optional(z.iso.date({ error: 'To must be a date (YYYY-MM-DD)' })),
  accountId: optional(z.uuid({ error: 'Unknown Account' })),
  /** Imported from a bank file, or entered by hand. */
  status: optional(z.enum(TRANSACTION_STATUSES, { error: 'Status must be imported or manual' })),
  /** Signed amount range in minor units, both ends inclusive (expenses are negative). */
  amountMin: optional(z.number().int({ error: 'Minimum amount must be an amount' })),
  amountMax: optional(z.number().int({ error: 'Maximum amount must be an amount' })),
  /** Only money in, or only money out; a zero amount is neither. */
  direction: optional(z.enum(DIRECTIONS, { error: 'Direction must be in or out' })),
  /** Size range in minor units (the amount without its sign), both ends inclusive. */
  sizeMin: optional(size),
  sizeMax: optional(size),
  /**
   * Substring of the raw description, counterparty name or payment reference, ignoring case,
   * accents and repeated spaces.
   */
  text: optional(
    z
      .string()
      .trim()
      .max(MAX_TEXT_LENGTH, `Search text must be at most ${MAX_TEXT_LENGTH} characters`),
  ),
  payeeId: optional(z.uuid({ error: 'Unknown Payee' })),
  categoryId: optional(z.uuid({ error: 'Unknown Category' })),
  /** The Category's group (or a Split line's): the Categories page's Recent Transactions. */
  groupId: optional(z.uuid({ error: 'Unknown Category group' })),
  tagId: optional(z.uuid({ error: 'Unknown Tag' })),
  /** The type of the Category's group (or a Split line's): income, expense or capital. */
  groupType: optional(
    z.enum(CATEGORY_GROUP_TYPES, {
      error: 'Category group type must be Income, Expense or Capital',
    }),
  ),
  /** Only Transactions with no Category that are not in a Transfer. */
  unclassified: optional(z.boolean()),
  /** Only Transactions with a Transfer side, or no whole-Transaction Transfers. */
  transfer: optional(
    z.enum(TRANSFER_FILTERS, { error: 'Transfer filter must be only or exclude' }),
  ),
  /**
   * `missing`: only Transactions in a foreign Currency with no FX rate on or before their
   * booking date, the ones reports leave out (ADR-0002).
   */
  fxRate: optional(z.enum(FX_RATE_FILTERS, { error: 'FX rate filter must be missing' })),
  /**
   * Normalised raw description, as the Unclassified groups key them. Not blank-stripped: the
   * empty key is the group of Transactions with no description.
   */
  descriptionKey: z.string().max(MAX_DESCRIPTION_KEY_LENGTH).optional(),
};

export const transactionQueryInput = z
  .object({
    ...transactionFilterFields,
    page: z.number().int().min(1, 'Page must be 1 or more').default(1),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_PAGE_SIZE, `At most ${MAX_PAGE_SIZE} Transactions per page`)
      .default(DEFAULT_PAGE_SIZE),
  })
  .superRefine((input, issues) => {
    if (input.from && input.to && input.from > input.to) {
      issues.addIssue({ code: 'custom', message: 'From must not be after To' });
    }
    if (
      input.amountMin !== undefined &&
      input.amountMax !== undefined &&
      input.amountMin > input.amountMax
    ) {
      issues.addIssue({
        code: 'custom',
        message: 'Minimum amount must not be above maximum amount',
      });
    }
    if (
      input.sizeMin !== undefined &&
      input.sizeMax !== undefined &&
      input.sizeMin > input.sizeMax
    ) {
      issues.addIssue({ code: 'custom', message: 'The first amount must not be above the second' });
    }
  });

/** Filters plus the page to return. */
export type TransactionQuery = z.input<typeof transactionQueryInput>;
type ParsedQuery = z.output<typeof transactionQueryInput>;

export interface SqlCondition {
  /** `WHERE ...` or the empty string. Columns use alias `t` for the Transaction. */
  sql: string;
  params: unknown[];
}

/** The filters on a Category: the Category itself, its group and the group's type. */
type CategoryFilter = Pick<ParsedQuery, 'categoryId' | 'groupId' | 'groupType'>;

/** Placeholders (`$n`) of the Category filters that are set. */
interface CategoryPlaceholders {
  categoryId?: string;
  groupId?: string;
  groupType?: string;
}

/** The Category filters as conditions on one Category column; empty when neither is set. */
function categoryConditions(column: string, placeholders: CategoryPlaceholders): string[] {
  const { categoryId, groupId, groupType } = placeholders;
  return [
    ...(categoryId ? [`${column} = ${categoryId}::uuid`] : []),
    ...(groupId
      ? [
          `EXISTS (SELECT 1 FROM category fc WHERE fc.id = ${column} AND fc.group_id = ${groupId}::uuid)`,
        ]
      : []),
    ...(groupType
      ? [
          `EXISTS (SELECT 1 FROM category fc JOIN category_group fg ON fg.id = fc.group_id
                   WHERE fc.id = ${column} AND fg.type = ${groupType})`,
        ]
      : []),
  ];
}

/** Adds the set Category filters to `params`, returning their placeholders. */
function categoryPlaceholders(
  input: CategoryFilter,
  param: (value: unknown) => string,
): CategoryPlaceholders {
  return {
    categoryId: input.categoryId === undefined ? undefined : param(input.categoryId),
    groupId: input.groupId === undefined ? undefined : param(input.groupId),
    groupType: input.groupType === undefined ? undefined : param(input.groupType),
  };
}

/** Whether a Transaction (alias `t`) itself carries the Tag in placeholder `p`. */
function transactionHasTag(p: string): string {
  return `EXISTS (SELECT 1 FROM transaction_tag tt WHERE tt.transaction_id = t.id AND tt.tag_id = ${p}::uuid)`;
}

/** Whether a Split line (alias `sl`) itself carries the Tag in placeholder `p`. */
function splitLineHasTag(p: string): string {
  return `EXISTS (SELECT 1 FROM split_line_tag slt WHERE slt.split_line_id = sl.id AND slt.tag_id = ${p}::uuid)`;
}

/** The filters a Split line meets or not: the Category filters, the Payee and the Tag. */
export type SplitLineFilter = Pick<
  ParsedQuery,
  'categoryId' | 'groupId' | 'groupType' | 'payeeId' | 'tagId' | 'transfer'
>;

/** Placeholders (`$n`) of the Split line filters that are set. */
interface SplitLinePlaceholders {
  category: CategoryPlaceholders;
  payeeId?: string;
  tagId?: string;
}

/** Adds the set Split line filters to `params`, returning their placeholders. */
function splitLinePlaceholders(
  input: SplitLineFilter,
  param: (value: unknown) => string,
): SplitLinePlaceholders {
  return {
    category: categoryPlaceholders(input, param),
    payeeId: input.payeeId === undefined ? undefined : param(input.payeeId),
    tagId: input.tagId === undefined ? undefined : param(input.tagId),
  };
}

/** The Category, Payee and Tag filters on the Transaction's (alias `t`) own values. */
function ownConditions({ category, payeeId, tagId }: SplitLinePlaceholders): string[] {
  return [
    ...(payeeId ? [`t.payee_id = ${payeeId}::uuid`] : []),
    ...categoryConditions('t.category_id', category),
    ...(tagId ? [transactionHasTag(tagId)] : []),
  ];
}

const NOT_A_TRANSFER_LINE = 'sl.transfer_id IS NULL';

/**
 * The same filters on one Split line (alias `sl`, its Transaction `t`). A line matches the Payee
 * filter by its reported Payee, which a Transfer line has none of (ADR-0006), and the Tag filter
 * by its own Tags or its Transaction's. With Transfers excluded, a Transfer line carries no
 * matching Tag, as a Tag total leaves it out.
 */
function lineConditions(
  { category, payeeId, tagId }: SplitLinePlaceholders,
  excludesTransfers: boolean,
): string[] {
  return [
    ...categoryConditions('sl.category_id', category),
    ...(payeeId ? [NOT_A_TRANSFER_LINE, `${REPORTED_PAYEE_ID} = ${payeeId}::uuid`] : []),
    ...(tagId ? [`(${splitLineHasTag(tagId)} OR ${transactionHasTag(tagId)})`] : []),
    ...(tagId && excludesTransfers ? [NOT_A_TRANSFER_LINE] : []),
  ];
}

/**
 * The Category, Payee and Tag filters as conditions on a Split line (alias `sl`, its Transaction
 * `t`), with parameters numbered from `$<firstParam>`: a split Transaction's part that matched,
 * which the export writes and the list's totals count. Empty when none is set.
 */
export function splitLineFilter(
  input: SplitLineFilter,
  firstParam: number,
): { conditions: string[]; params: unknown[] } {
  const params: unknown[] = [];
  const param = (value: unknown): string => {
    params.push(value);
    return `$${firstParam + params.length - 1}`;
  };
  const placeholders = splitLinePlaceholders(input, param);
  return { conditions: lineConditions(placeholders, input.transfer === 'exclude'), params };
}

/**
 * SQL (alias `t`) for the summed amount of a split Transaction's Split lines matching the
 * Category, Payee and Tag filters, the part of it the list counts, with parameters numbered from
 * `$<firstParam>`. NULL for an unsplit Transaction, or when none of these filters is set: it
 * counts whole.
 */
export function matchingSplitAmountSql(
  input: SplitLineFilter,
  firstParam: number,
): { sql: string; params: unknown[] } {
  const { conditions, params } = splitLineFilter(input, firstParam);
  if (conditions.length === 0) return { sql: 'NULL::bigint', params };
  const sql = `(SELECT sum(sl.amount_minor)::bigint FROM split_line sl
                WHERE sl.transaction_id = t.id AND ${conditions.join(' AND ')})`;
  return { sql, params };
}

/**
 * The Transaction list's filters as a parameterised WHERE clause, used by the list, the CSV
 * export and Bulk edits. The Category, Payee and Tag filters match an unsplit Transaction by its
 * own values, and a split one by any one Split line meeting all of them (ADR-0004, ADR-0006), so
 * every split Transaction listed has a part that matched.
 */
export function filterConditions(input: ParsedQuery): SqlCondition {
  return buildConditions(input, true);
}

/**
 * The same filters for applying Rules to existing Transactions: the Category, Payee and
 * Tag filters match the Transaction's own Category, Payee and Tags only. Rules never classify a
 * split Transaction, so they don't select it by its Split lines (ADR-0004).
 */
export function ruleFilterConditions(input: ParsedQuery): SqlCondition {
  return buildConditions(input, false);
}

function buildConditions(input: ParsedQuery, matchSplitLines: boolean): SqlCondition {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const param = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };
  const where = (sql: (param: string) => string, value: unknown): void => {
    if (value !== undefined) conditions.push(sql(param(value)));
  };

  where((p) => `t.booking_date >= ${p}::date`, input.from);
  where((p) => `t.booking_date <= ${p}::date`, input.to);
  where((p) => `t.account_id = ${p}::uuid`, input.accountId);
  where((p) => `t.is_manual = ${p}`, input.status && input.status === 'manual');
  where((p) => `t.amount_minor >= ${p}`, input.amountMin);
  where((p) => `t.amount_minor <= ${p}`, input.amountMax);
  if (input.direction) {
    conditions.push(input.direction === 'in' ? 't.amount_minor > 0' : 't.amount_minor < 0');
  }
  where((p) => `abs(t.amount_minor) >= ${p}`, input.sizeMin);
  where((p) => `abs(t.amount_minor) <= ${p}`, input.sizeMax);
  where(
    (p) => `t.search_text LIKE '%' || normalize_search_text(${p}) || '%'`,
    input.text && escapeLike(input.text),
  );
  const placeholders = splitLinePlaceholders(input, param);
  const own = ownConditions(placeholders);
  if (own.length > 0 && matchSplitLines) {
    const line = lineConditions(placeholders, input.transfer === 'exclude').join(' AND ');
    conditions.push(`((NOT ${IS_SPLIT} AND ${own.join(' AND ')}) OR ${splitLineExists(line)})`);
  } else {
    conditions.push(...own);
  }
  where((p) => `(${UNCLASSIFIED_CONDITION}) = ${p}`, input.unclassified);
  where((p) => `t.description_key = ${p}`, input.descriptionKey);
  if (input.transfer === 'only') {
    conditions.push(
      `(t.transfer_id IS NOT NULL OR ${splitLineExists('sl.transfer_id IS NOT NULL')})`,
    );
  } else if (input.transfer === 'exclude') {
    conditions.push('t.transfer_id IS NULL');
  }
  where(
    (p) => `t.currency <> ${p} AND NOT EXISTS (
      SELECT 1 FROM fx_rate r WHERE r.currency = t.currency AND r.date <= t.booking_date)`,
    input.fxRate === 'missing' ? BASE_CURRENCY : undefined,
  );

  return { sql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}
