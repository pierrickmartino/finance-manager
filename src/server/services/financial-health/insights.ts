import { daysBetween } from '@/lib/dates';
import type {
  Assessment,
  DataConfidence,
  FinancialHealth,
  FinancialIndicator,
  HealthDimension,
} from '@/lib/financial-health/indicator';
import { dimensionOf } from '@/lib/financial-health/indicator';
import type { FinancialInsight, RuleNotChecked } from '@/lib/financial-health/insight';
import { bothConfidences } from './confidence';
import {
  type Basis,
  type BesideIndicators,
  type InsightRule,
  RULES,
  type ReadIndicator,
  type Rule,
} from './insight-rules';
import { RULE_THRESHOLDS, INSIGHT_SEVERITY } from './thresholds';

/**
 * Runs Financial health's rules (ADR-0062) over what the dimensions worked out: what each finds, in
 * order, a cause inside its result, and which could not be checked. It reads nothing else.
 */

type Checked =
  | { kind: 'fired'; insight: FinancialInsight }
  | { kind: 'notChecked'; notChecked: RuleNotChecked }
  | { kind: 'silent' };

/** What the dimensions worked out, as the rules read it. */
interface Worked {
  read: ReadIndicator;
  has: (id: string) => boolean;
  beside: BesideIndicators;
}

/** Why a rule can't be checked, before it reads a figure; null when it can. */
function obstacle(
  { needsPeriod, readsChange }: InsightRule,
  judged: readonly FinancialIndicator[],
): RuleNotChecked['reason'] | null {
  const { minPeriodDays } = RULE_THRESHOLDS;
  for (const { reference } of needsPeriod ? judged : []) {
    if (reference.kind !== 'period') continue;
    const days = daysBetween(reference.from, reference.to) + 1;
    if (days < minPeriodDays)
      return {
        text: `It needs a Period of at least ${minPeriodDays} days: this one has ${days}.`,
      };
  }
  const without = judged.find(({ value }) => value === null);
  if (without) return without.confidence.reasons[0]!;
  const uncompared = readsChange && judged.find(({ change }) => change === null);
  if (!uncompared) return null;
  const { comparisonNote } = uncompared;
  return { text: `${comparisonNote ?? 'Not compared: there is no Comparison period'}.` };
}

const confidenceOf = (
  { readsChange }: InsightRule,
  { confidence, change }: FinancialIndicator,
): DataConfidence => (readsChange && change ? change.confidence : confidence);

/** What a rule's insight stands on, from the indicators it judges; null when it does not apply. */
function basisOf(rule: InsightRule, { read, has, beside }: Worked): Basis | null {
  if (rule.basis) return rule.basis(beside);
  if (rule.mayNotApply && !rule.judges.every(has)) return null;
  const judged = rule.judges.map(read);
  const reason = obstacle(rule, judged);
  if (reason) return { reason };
  const lacking = rule.lacks?.(read);
  if (lacking) return { reason: { text: lacking } };
  return {
    reason: null,
    dimension: judged[0]!.dimension,
    confidence: judged.map((indicator) => confidenceOf(rule, indicator)).reduce(bothConfidences),
    indicatorIds: rule.judges,
    assumptions: [...new Set(judged.flatMap(({ calculation }) => calculation.limits))],
    links: judged.flatMap(({ label, href, change }) => {
      const opened = (rule.readsChange && change?.href) || href;
      return opened ? [{ label: `See the data behind ${label}`, href: opened }] : [];
    }),
  };
}

function check([id, rule]: Rule, worked: Worked): Checked {
  const { title, assessment, condition } = rule;
  const basis = basisOf(rule, worked);
  if (basis === null) return { kind: 'silent' };
  if (basis.reason !== null) {
    return { kind: 'notChecked', notChecked: { rule: id, title, reason: basis.reason } };
  }
  const finding = rule.find(worked.read, worked.beside);
  if (finding === null) return { kind: 'silent' };
  const insight: FinancialInsight = {
    rule: id,
    dimension: basis.dimension,
    title,
    message: finding.message,
    assessment,
    confidence: basis.confidence,
    indicatorIds: basis.indicatorIds,
    condition,
    assumptions: basis.assumptions,
    links: finding.links ?? basis.links,
    chfAtStake: Math.abs(finding.chfAtStake),
    causes: [],
  };
  return { kind: 'fired', insight };
}

const ASSESSMENT_ORDER: Record<Assessment, number> = { toWatch: 0, neutral: 1, positive: 2 };
const CONFIDENCE_ORDER: Record<DataConfidence['level'], number> = {
  complete: 0,
  partial: 1,
  unavailable: 2,
};

const severityOf = (rule: string): number => INSIGHT_SEVERITY[rule as Rule[0]];

/** The first criterion that tells two insights apart, never a number combining them (ADR-0062). */
const byImportance = (a: FinancialInsight, b: FinancialInsight): number =>
  ASSESSMENT_ORDER[a.assessment] - ASSESSMENT_ORDER[b.assessment] ||
  severityOf(a.rule) - severityOf(b.rule) ||
  CONFIDENCE_ORDER[a.confidence.level] - CONFIDENCE_ORDER[b.confidence.level] ||
  b.chfAtStake - a.chfAtStake ||
  a.rule.localeCompare(b.rule);

/** `fired`, in order, with each told inside the first of its hosts that fired too. */
function toldInside(fired: readonly FinancialInsight[]): FinancialInsight[] {
  const rules = new Map<string, InsightRule>(RULES);
  const hostOf = ({ rule }: FinancialInsight): string | undefined =>
    rules.get(rule)?.toldInside?.find((host) => fired.some((insight) => insight.rule === host));
  const inOrder = [...fired].sort(byImportance);
  return inOrder
    .filter((insight) => hostOf(insight) === undefined)
    .map((insight) => ({
      ...insight,
      causes: inOrder.filter((cause) => hostOf(cause) === insight.rule),
    }));
}

/** An indicator is as the insights resting on it say, the one to watch first; else neutral. */
function assessed(
  dimensions: readonly HealthDimension[],
  fired: readonly FinancialInsight[],
): HealthDimension[] {
  const assessmentOf = (id: string): Assessment => {
    const said = fired
      .filter(({ indicatorIds }) => indicatorIds.includes(id))
      .map(({ assessment }) => assessment);
    return (['toWatch', 'positive'] as const).find((one) => said.includes(one)) ?? 'neutral';
  };
  return dimensions.map((dimension) => ({
    ...dimension,
    indicators: dimension.indicators.map((indicator) => ({
      ...indicator,
      assessment: assessmentOf(indicator.id),
    })),
  }));
}

/** The dimensions with their indicators assessed, and what the rules say of them. */
export function withInsights(
  dimensions: readonly HealthDimension[],
): Pick<FinancialHealth, 'dimensions' | 'insights' | 'notChecked'> {
  const indicators = new Map(
    dimensions.flatMap((dimension) => dimension.indicators).map((one) => [one.id, one]),
  );
  const read: ReadIndicator = (id) => {
    const found = indicators.get(id);
    if (!found) throw new Error(`No Financial indicator "${id}" for a rule to read`);
    return found;
  };
  const worked: Worked = {
    read,
    has: (id) => indicators.has(id),
    beside: {
      mortgageRisk: dimensionOf({ dimensions }, 'debt').mortgageRisk,
      yearlyCategoryIncreases: dimensionOf({ dimensions }, 'spendingStructure')
        .yearlyCategoryIncreases,
    },
  };
  const checked = RULES.map((rule) => check(rule, worked));
  const fired = checked.flatMap((one) => (one.kind === 'fired' ? [one.insight] : []));
  return {
    dimensions: assessed(dimensions, fired),
    insights: toldInside(fired),
    notChecked: checked.flatMap((one) => (one.kind === 'notChecked' ? [one.notChecked] : [])),
  };
}
