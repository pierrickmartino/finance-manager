import { periodDates } from '@/lib/analytics/period';
import type {
  Assessment,
  DataConfidence,
  FinancialHealth,
  FinancialIndicator,
  HealthDimension,
  IndicatorChange,
  IndicatorReference,
} from '@/lib/financial-health/indicator';
import type { FinancialInsight, RuleNotChecked } from '@/lib/financial-health/insight';
import {
  CONFIDENCE_WORDS,
  changeWords,
  reasonWords,
  referenceWords,
  textWords,
  valueWords,
} from '@/lib/financial-health/words';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS, type Formatter } from '@/lib/format';
import type { CritiqueSection } from '.';
import {
  citeReasons,
  type ConfidenceReferences,
  NO_REFERENCES,
  referencesBlock,
  sharedReferences,
} from './confidence-references';
import { changeInWords, PROMPT_NUMBER_FORMAT, readingInWords } from './format';

/**
 * Financial health over the page's Period (ADR-0062), from the service its page reads, which is
 * asked to name nothing (`BY_KIND`). This section writes chosen fields only: never a link, a
 * calculation's inputs or a dimension's own data (`otherBalanceCauses` holds Account names).
 */

/** The page's own words for a figure, in the prompt's one number format and its dates in words. */
const FMT: Formatter = {
  ...createFormatter({ ...DEFAULT_DISPLAY_SETTINGS, numberFormat: PROMPT_NUMBER_FORMAT }),
  date: (value) => {
    if (value instanceof Date) throw new Error('Financial health states days, never a moment');
    return periodDates({ from: value, to: value });
  },
};

const ASSESSED: Record<Assessment, string> = {
  positive: 'positive',
  neutral: 'neutral',
  toWatch: 'to watch',
};

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** Why a figure is not Complete, and what is noted all the same, a sentence each. */
const reasonTexts = ({ reasons, note }: DataConfidence): string[] =>
  (note ? [...reasons, note] : reasons).map((reason) => reasonWords(reason, FMT));

/** "Complete.", "Partial (DC-1 ×2, DC-3). Unclassified money is above 5% …". */
function confidenceInWords(confidence: DataConfidence, references: ConfidenceReferences): string {
  const { cited, inFull } = citeReasons(reasonTexts(confidence), references);
  const citations = cited.length > 0 ? ` (${cited.join(', ')})` : '';
  return [`${CONFIDENCE_WORDS[confidence.level]}${citations}.`, ...inFull].join(' ');
}

/** The Data confidence of an indicator's change, when it says other than the indicator's own. */
function confidenceOfChange({ confidence, change }: FinancialIndicator): DataConfidence | null {
  if (!change) return null;
  const inFull = (one: DataConfidence) => confidenceInWords(one, NO_REFERENCES);
  return inFull(change.confidence) === inFull(confidence) ? null : change.confidence;
}

/** The reasons about the data, the only ones shared: a figure's own say why on its line. */
const dataTexts = (confidence: DataConfidence): string[] =>
  confidence.reasons.filter(({ about }) => about).map((reason) => reasonWords(reason, FMT));

/** The data reasons under each Data confidence the section states, in the order it states them. */
function reasonPlaces({ insights, dimensions }: FinancialHealth): string[][] {
  const indicators = dimensions.flatMap((dimension) => dimension.indicators);
  return [
    ...insights
      .flatMap((insight) => [insight, ...insight.causes])
      .map(({ confidence }) => dataTexts(confidence)),
    ...indicators.flatMap((indicator) => {
      const ofChange = confidenceOfChange(indicator);
      return [indicator.confidence, ...(ofChange ? [ofChange] : [])].map(dataTexts);
    }),
  ];
}

/** "over the Period (20 Feb 2025 – 20 May 2025)", "on 20 May 2025". */
function readOver(reference: IndicatorReference): string {
  const { name, dates } = referenceWords(reference, FMT);
  return reference.kind === 'date' ? lowerFirst(name) : `${lowerFirst(name)} (${dates})`;
}

/** "change CHF +500 (+25.0%) vs 22 Nov – 19 Feb, from CHF 2'000". */
function changeSentence(change: IndicatorChange, earlier: FinancialIndicator['earlier']): string {
  const moved = change.unit === 'chf' ? changeInWords(change) : changeWords(change, FMT);
  const from = earlier ? `, from ${valueWords(earlier, FMT)}` : '';
  return `; change ${moved} ${change.label}${from}`;
}

function indicatorLine(indicator: FinancialIndicator, references: ConfidenceReferences): string {
  const { label, description, value, reference, earlier, change, comparisonNote } = indicator;
  const stated = value ? valueWords(value, FMT) : CONFIDENCE_WORDS.unavailable;
  const compared = change ? changeSentence(change, earlier) : '';
  const ofChange = confidenceOfChange(indicator);
  return [
    `- ${label}: ${stated}, ${readOver(reference)}${compared}.`,
    ...(comparisonNote ? [`${comparisonNote}.`] : []),
    `Data confidence: ${confidenceInWords(indicator.confidence, references)}`,
    ...(ofChange
      ? [`Data confidence of the change: ${confidenceInWords(ofChange, references)}`]
      : []),
    `Meaning: ${description}`,
  ].join(' ');
}

function dimensionBlock(dimension: HealthDimension, references: ConfidenceReferences): string[] {
  const { id, label, indicators } = dimension;
  const lines = [
    ...indicators.map((indicator) => indicatorLine(indicator, references)),
    ...(id === 'debt' && dimension.mortgageRisk === null
      ? ['No Mortgage is recorded, so there is no figure of one, nor a Rate headroom.']
      : []),
  ];
  return lines.length === 0 ? [] : [[`### ${label}`, '', ...lines].join('\n')];
}

function insightLine(insight: FinancialInsight, references: ConfidenceReferences): string {
  const { rule, title, assessment, message, condition, confidence, assumptions } = insight;
  return [
    `${title} (${rule}), ${ASSESSED[assessment]}.`,
    textWords(message, FMT),
    `Condition: ${textWords(condition, FMT)}`,
    `Data confidence: ${confidenceInWords(confidence, references)}`,
    ...(assumptions.length > 0 ? [`Assumptions: ${assumptions.join(' ')}`] : []),
  ].join(' ');
}

const insightsBlock = ({ insights }: FinancialHealth, references: ConfidenceReferences): string =>
  [
    '### Financial insights, the most important first',
    '',
    ...(insights.length === 0 ? ['No rule found anything to report over this Period.'] : []),
    ...insights.flatMap((insight, index) => [
      `${index + 1}. ${insightLine(insight, references)}`,
      ...insight.causes.map((cause) => `   - Part of it: ${insightLine(cause, references)}`),
    ]),
  ].join('\n');

const notCheckedLine = ({ rule, title, reason }: RuleNotChecked): string =>
  `- ${title} (${rule}): ${reasonWords(reason, FMT)}`;

const notCheckedBlock = ({ notChecked }: FinancialHealth): string =>
  [
    '### Rules not checked',
    '',
    ...(notChecked.length === 0
      ? ['Every rule that applies was checked.']
      : notChecked.map(notCheckedLine)),
  ].join('\n');

const introduction = ({ thresholdsVersion }: FinancialHealth): string[] => [
  "What the figures mean: Financial indicators in six dimensions, and what fixed rules find in them. It reads the page's Period and ignores Card Periods; an indicator read on another day or stretch of days says so.",
  'Expense is shown as a positive amount. Shares are of Income or of Expense, without Unclassified money, so they can differ from the shares given elsewhere in this prompt.',
  'Data confidence is Complete, Partial or Unavailable, with why. An Unavailable figure is not known: do not read it as zero or estimate it.',
  `The rules and their thresholds (version ${thresholdsVersion}) are product heuristics, not financial standards. There is no overall score.`,
];

export const financialHealthSection: CritiqueSection = async ({ financialHealth }) => {
  const { reading, health } = financialHealth;
  const loaded = await health;
  if (loaded === null) {
    return '## Financial health\n\nThere are no Transactions yet, so there is nothing to read.';
  }
  const references = sharedReferences(reasonPlaces(loaded));
  return [
    [
      '## Financial health',
      '',
      `Period: ${readingInWords(reading)}.`,
      ...introduction(loaded),
    ].join('\n'),
    ...referencesBlock(references),
    insightsBlock(loaded, references),
    notCheckedBlock(loaded),
    ...loaded.dimensions.flatMap((dimension) => dimensionBlock(dimension, references)),
  ].join('\n\n');
};
