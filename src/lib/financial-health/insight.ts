import type {
  Assessment,
  ConfidenceReason,
  DataConfidence,
  DimensionId,
  HealthLink,
  IndicatorValue,
} from './indicator';

/**
 * What Financial health's rules return (GLOSSARY: Financial insight; ADR-0062): the Financial
 * insights in order, and the rules that could not be checked.
 */

/** A rule's number, from "FH-001": what an insight is known by. */
export type RuleId = `FH-${string}`;

/** A text with figures in it, each kept unrounded: `textWords` writes both. */
export type HealthText = readonly (string | IndicatorValue)[];

/** GLOSSARY: Financial insight. What one rule finds, at most one per rule. */
export interface FinancialInsight {
  rule: RuleId;
  dimension: DimensionId;
  title: string;
  /** What it finds, with its actual figures. */
  message: HealthText;
  assessment: Assessment;
  /** That of the indicators it rests on: never `unavailable`, which gives no insight. */
  confidence: DataConfidence;
  /** The Financial indicators it rests on, by identifier. */
  indicatorIds: readonly string[];
  /** When the rule fires, with its threshold. */
  condition: HealthText;
  /** What its figures leave out or assume, a sentence each. */
  assumptions: readonly string[];
  links: readonly HealthLink[];
  /** In CHF minor units, never below zero: puts insights alike in all else in order. */
  chfAtStake: number;
  /** The insights told inside this one, being part of what caused it, in order. */
  causes: readonly FinancialInsight[];
}

/** A rule that could not say whether it fires, and why: silence is never good news. */
export interface RuleNotChecked {
  rule: RuleId;
  title: string;
  reason: ConfidenceReason;
}
