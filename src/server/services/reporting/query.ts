import { z } from 'zod';
import { CATEGORY_GROUP_TYPES } from '../categories/model';
import {
  TIME_AXES,
  REPORT_AXES,
  MEASURES,
  MAX_LIVE_PERIODS,
  MONEY_DIRECTIONS,
} from '@/lib/reporting/axes';

/**
 * The report query definition (spec 99–103): filters, a date range, up to two axes and a
 * measure. It is stored as JSON on a Card and compiled into one SQL query by the engine.
 */

export {
  TIME_AXES,
  REPORT_AXES,
  AXIS_LABELS,
  isTimeAxis,
  MEASURES,
  MEASURE_LABELS,
  MAX_LIVE_PERIODS,
  MONEY_DIRECTIONS,
  MONEY_DIRECTION_LABELS,
  UNCLASSIFIED_LABEL,
  type TimeAxis,
  type ReportAxis,
  type Measure,
  type MoneyDirection,
} from '@/lib/reporting/axes';

/** The longest fixed range, in days (about 50 years). */
const MAX_FIXED_DAYS = 18_300;

const isoDate = (what: string) => z.iso.date({ error: `${what} must be a date (YYYY-MM-DD)` });
const ids = (what: string) => z.array(z.uuid({ error: `Unknown ${what}` })).max(500);

/** Days inside a fixed range left out of it: the range is then the two stretches either side. */
const exceptSpan = z
  .object({ from: isoDate('Except from'), to: isoDate('Except to') })
  .refine((span) => span.from <= span.to, 'Except from must not be after Except to');

const fixedRange = z
  .object({
    kind: z.literal('fixed'),
    from: isoDate('From'),
    to: isoDate('To'),
    except: exceptSpan.optional(),
  })
  .refine((range) => range.from <= range.to, 'From must not be after To')
  .refine(
    (range) => Date.parse(range.to) - Date.parse(range.from) <= MAX_FIXED_DAYS * 86_400_000,
    'The date range must be at most 50 years',
  );

/**
 * The last N complete days, months, quarters or years; optionally followed by the current one.
 * Days are not capped (ADR-0020), beyond the bound every range has: about 50 years.
 */
const lastPeriodsRange = z
  .object({
    kind: z.literal('last'),
    count: z
      .number()
      .int()
      .min(1, 'Show at least one period')
      .max(MAX_FIXED_DAYS, 'The date range must be at most 50 years'),
    unit: z.enum(TIME_AXES, { error: 'Period must be day, month, quarter or year' }),
    includeCurrent: z.boolean().default(false),
  })
  .refine((range) => range.unit === 'day' || range.count <= MAX_LIVE_PERIODS, {
    message: `Show at most ${MAX_LIVE_PERIODS} periods`,
    path: ['count'],
  });

/** January to the last complete month of this year; optionally with the current month. */
const yearToDateRange = z.object({
  kind: z.literal('yearToDate'),
  includeCurrent: z.boolean().default(false),
});

export const dateRangeInput = z.discriminatedUnion(
  'kind',
  [fixedRange, lastPeriodsRange, yearToDateRange],
  { error: 'Choose a date range' },
);
export type DateRange = z.output<typeof dateRangeInput>;

const filtersInput = z
  .object({
    accountIds: ids('Account'),
    categoryGroupIds: ids('Category group'),
    categoryIds: ids('Category'),
    payeeIds: ids('Payee'),
    tagIds: ids('Tag'),
    categoryGroupTypes: z.array(
      z.enum(CATEGORY_GROUP_TYPES, {
        error: 'Category group type must be Income, Expense or Capital',
      }),
    ),
    currencies: z.array(z.string().regex(/^[A-Z]{3}$/, 'Currency must be an ISO code')).max(50),
    /**
     * Selects what is still Unclassified (GLOSSARY): the amounts with neither a Category nor a
     * Transfer, alongside `categoryGroupTypes`. Alone, a report keeps only those.
     */
    includeUnclassified: z.boolean(),
    /**
     * With `includeUnclassified`: keeps only money in, or only money out, of what is still
     * Unclassified, leaving the Categories' amounts whole. "Spent" reads it (ADR-0047): Expense
     * net of its refunds, plus the Unclassified money out.
     */
    unclassifiedDirection: z.enum(MONEY_DIRECTIONS, {
      error: 'Unclassified direction must be in or out',
    }),
    /**
     * Keeps only money in (positive) or money out (negative), by each reported amount's own
     * sign: a Split line's, not its Transaction's.
     */
    direction: z.enum(MONEY_DIRECTIONS, { error: 'Direction must be in or out' }),
  })
  .partial();
export type ReportFilters = z.output<typeof filtersInput>;

export const reportQueryInput = z
  .object({
    filters: filtersInput.default({}),
    dateRange: dateRangeInput,
    rows: z.enum(REPORT_AXES, { error: 'Unknown row axis' }).nullable().default(null),
    columns: z.enum(REPORT_AXES, { error: 'Unknown column axis' }).nullable().default(null),
    measure: z.enum(MEASURES, { error: 'Measure must be sum, count or average' }).default('sum'),
    /** The period the `average` measure divides by. */
    averagePer: z.enum(TIME_AXES).default('month'),
    /**
     * Capital is left out of every report by default (spec 51, 110), so income and expense
     * figures show the day-to-day economy. Net cash flow sets this. Filtering on the Capital
     * Category group type includes it too.
     */
    includeCapital: z.boolean().default(false),
  })
  .refine(
    (query) => query.rows === null || query.rows !== query.columns,
    'Rows and columns must use different axes',
  );

/** A report query as callers write it (defaults may be left out). */
export type ReportQueryInput = z.input<typeof reportQueryInput>;
/** A report query with every default filled in. */
export type ReportQuery = z.output<typeof reportQueryInput>;
