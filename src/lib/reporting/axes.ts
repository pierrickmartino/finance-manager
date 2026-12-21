/*
 * Report axes, measures, money directions and their labels. No schema library here: client
 * components import these, so they must not pull zod into the browser bundle.
 */

export const TIME_AXES = ['day', 'month', 'quarter', 'year'] as const;
export type TimeAxis = (typeof TIME_AXES)[number];

export const REPORT_AXES = [
  ...TIME_AXES,
  'categoryGroupType',
  'categoryGroup',
  'category',
  'account',
  'payee',
  'tag',
  'currency',
] as const;
export type ReportAxis = (typeof REPORT_AXES)[number];

export const AXIS_LABELS: Record<ReportAxis, string> = {
  day: 'Day',
  month: 'Month',
  quarter: 'Quarter',
  year: 'Year',
  categoryGroupType: 'Category group type',
  categoryGroup: 'Category group',
  category: 'Category',
  account: 'Account',
  payee: 'Payee',
  tag: 'Tag',
  currency: 'Currency',
};

export function isTimeAxis(axis: ReportAxis | null | undefined): axis is TimeAxis {
  return (TIME_AXES as readonly string[]).includes(axis ?? '');
}

export const MEASURES = ['sum', 'count', 'average'] as const;
export type Measure = (typeof MEASURES)[number];

export const MEASURE_LABELS: Record<Measure, string> = {
  sum: 'Sum',
  count: 'Count',
  average: 'Average per period',
};

/** The longest live range of months, quarters or years, in periods. Days are not capped. */
export const MAX_LIVE_PERIODS = 120;

/** Money in (a positive amount) or money out (a negative one). */
export const MONEY_DIRECTIONS = ['in', 'out'] as const;
export type MoneyDirection = (typeof MONEY_DIRECTIONS)[number];

/** Each direction in words, as a Drill-down and Categories per interval's rows say it. */
export const MONEY_DIRECTION_LABELS: Record<MoneyDirection, string> = {
  in: 'Money in',
  out: 'Money out',
};

/** What is still Unclassified (GLOSSARY), as a report's "none" Category bucket is named. */
export const UNCLASSIFIED_LABEL = 'Unclassified';
