import {
  doubtsOfChange,
  type FinancialHealth,
  type FinancialIndicator,
  type HealthDimension,
} from './indicator';
import type { FinancialInsight, RuleId } from './insight';

/**
 * Financial health's register (ADR-0063): one row per Financial indicator, by dimension, each with
 * the Financial insights that rest on it. An insight that rests on none has a row of its own, so
 * every one can be found.
 */

/** A Financial insight told on a row. */
export interface ToldInsight {
  insight: FinancialInsight;
  /** The title of the insight it is a cause of; null when it stands on its own. */
  partOf: string | null;
}

interface Row {
  /** The indicator's identifier, or the rule's number for an insight's own row: unique. */
  id: string;
  /** The most important first. */
  told: readonly ToldInsight[];
}

export interface IndicatorRegisterRow extends Row {
  indicator: FinancialIndicator;
}

/** The row of an insight that rests on no indicator: `told` holds it alone. */
export interface InsightRegisterRow extends Row {
  indicator: null;
  told: readonly [ToldInsight];
}

export type RegisterRow = IndicatorRegisterRow | InsightRegisterRow;

export interface RegisterGroup {
  dimension: HealthDimension;
  rows: readonly RegisterRow[];
}

/** Every insight in order, each cause right after the one it is told inside. */
const withCauses = (
  insights: readonly FinancialInsight[],
  partOf: string | null = null,
): ToldInsight[] =>
  insights.flatMap((insight) => [
    { insight, partOf },
    ...withCauses(insight.causes, insight.title),
  ]);

/** The register's rows by dimension, in the page's order; a dimension with no row is left out. */
export function registerOf({
  dimensions,
  insights,
}: Pick<FinancialHealth, 'dimensions' | 'insights'>): RegisterGroup[] {
  const told = withCauses(insights);
  return dimensions
    .map((dimension): RegisterGroup => {
      const indicatorRows = dimension.indicators.map((indicator): IndicatorRegisterRow => ({
        id: indicator.id,
        indicator,
        told: told.filter(({ insight }) => insight.indicatorIds.includes(indicator.id)),
      }));
      const insightRows = told
        .filter(
          ({ insight }) => insight.dimension === dimension.id && insight.indicatorIds.length === 0,
        )
        .map((one): InsightRegisterRow => ({ id: one.insight.rule, indicator: null, told: [one] }));
      return { dimension, rows: [...indicatorRows, ...insightRows] };
    })
    .filter(({ rows }) => rows.length > 0);
}

/** What the register can be cut down to. */
export const REGISTER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'insights', label: 'With a Financial insight' },
  { id: 'doubts', label: 'Partial or Unavailable' },
] as const;

export type RegisterFilter = (typeof REGISTER_FILTERS)[number]['id'];

/** Whether the filter keeps a row; `doubts` counts a doubt over its change alone. */
export function isRowIn({ indicator, told }: RegisterRow, filter: RegisterFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'insights':
      return told.length > 0;
    case 'doubts':
      return indicator
        ? indicator.confidence.level !== 'complete' || doubtsOfChange(indicator) !== null
        : told.some(({ insight }) => insight.confidence.level !== 'complete');
  }
}

/** The row the page opens on: the one telling the most important insight, else the first. */
export function firstRowId(
  groups: readonly RegisterGroup[],
  leadingRule: RuleId | undefined,
): string | null {
  const rows = groups.flatMap((group) => group.rows);
  const leading = rows.find(({ told }) => told.some(({ insight }) => insight.rule === leadingRule));
  return (leading ?? rows[0])?.id ?? null;
}
