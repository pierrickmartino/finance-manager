import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { SectionCard } from '@/app/analytics/section';
import { Fact, Facts } from '@/components/facts';
import { GoLink } from '@/components/links';
import { BADGE_CLASS, type BadgeTone, GROUP_LABEL_CLASS } from '@/components/surface';
import type {
  Assessment,
  ConfidenceReason,
  DimensionId,
  FinancialHealth,
} from '@/lib/financial-health/indicator';
import {
  dimensionInsights,
  type FinancialInsight,
  leadingInsights,
  type RuleNotChecked,
} from '@/lib/financial-health/insight';
import { ASSESSMENT_WORDS, CONFIDENCE_WORDS } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';
import { ConfidencePart, InlineLink, Part } from './detail-parts';
import { Figure, FigureText, ReasonText } from './figure';

const BADGE_TONE: Record<Assessment, BadgeTone> = {
  positive: 'positive',
  neutral: 'neutral',
  toWatch: 'warning',
};

interface HealthProps {
  health: FinancialHealth;
  fmt: Formatter;
}

interface InsightProps extends HealthProps {
  insight: FinancialInsight;
  /** Told inside another: its title stands a level lower. */
  isCause?: boolean;
}

/** The figures an insight rests on, its Data confidence and what it assumes, folded away. */
function InsightDetails({ insight, health, fmt, isCause = false }: InsightProps) {
  const { indicatorIds, confidence, assumptions, title } = insight;
  const heading = isCause ? 'h5' : 'h4';
  const indicators = health.dimensions
    .flatMap((dimension) => dimension.indicators)
    .filter(({ id }) => indicatorIds.includes(id));
  return (
    <details className="text-sm">
      <summary className="touch-target cursor-pointer text-muted">
        What it rests on<span className="sr-only">: {title}</span>
      </summary>
      <div className="mt-3 flex flex-col gap-4">
        {indicators.length > 0 && (
          <Facts label="Financial indicators">
            {indicators.map(({ id, label, value, href }) => (
              <Fact key={id} label={label}>
                {value && (
                  <FigureLink href={href}>
                    <Figure value={value} fmt={fmt} />
                  </FigureLink>
                )}
              </Fact>
            ))}
          </Facts>
        )}
        <ConfidencePart confidence={confidence} heading={heading} fmt={fmt} />
        <Part title="Assumptions" heading={heading}>
          <ul className="flex flex-col gap-1">
            {assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
        </Part>
      </div>
    </details>
  );
}

/** One Financial insight: its assessment in words, what it finds, its condition and its data. */
function Insight(props: InsightProps) {
  const { insight, health, fmt, isCause = false } = props;
  const { rule, title, message, assessment, confidence, condition, links, causes } = insight;
  const Heading = isCause ? 'h4' : 'h3';
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Heading className="font-medium">{title}</Heading>
        <span className={BADGE_CLASS[BADGE_TONE[assessment]]}>{ASSESSMENT_WORDS[assessment]}</span>
        {confidence.level === 'partial' && (
          <span className={BADGE_CLASS.warning}>{CONFIDENCE_WORDS.partial} data</span>
        )}
      </div>
      <p className="max-w-prose text-pretty">
        <FigureText text={message} fmt={fmt} />
      </p>
      <p className="max-w-prose text-xs text-muted">
        Rule {rule}. <FigureText text={condition} fmt={fmt} />
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {links.map(({ label, href }) => (
          <GoLink key={label} href={href}>
            {label}
          </GoLink>
        ))}
      </p>
      <InsightDetails {...props} />
      {causes.length > 0 && (
        <div className="mt-2 flex flex-col gap-3 border-l border-rule pl-4">
          <p className={GROUP_LABEL_CLASS}>Told with it</p>
          <ol aria-label={`Told with ${title}`} className="flex flex-col gap-5">
            {causes.map((cause) => (
              <Insight key={cause.rule} insight={cause} health={health} fmt={fmt} isCause />
            ))}
          </ol>
        </div>
      )}
    </li>
  );
}

function InsightList({
  insights,
  ...rest
}: HealthProps & { insights: readonly FinancialInsight[] }): ReactElement {
  return (
    <ol
      aria-label="Financial insights"
      className="flex flex-col divide-y divide-rule *:py-4 *:first:pt-0 *:last:pb-0"
    >
      {insights.map((insight) => (
        <Insight key={insight.rule} insight={insight} {...rest} />
      ))}
    </ol>
  );
}

/** The rules a same reason kept from being checked, told once. */
function byReason(notChecked: readonly RuleNotChecked[]) {
  const reasons = [...new Set(notChecked.map(({ reason }) => reason.text))];
  return reasons.map((text): { reason: ConfidenceReason; titles: string } => {
    const rules = notChecked.filter(({ reason }) => reason.text === text);
    return { reason: rules[0]!.reason, titles: rules.map(({ title }) => title).join(', ') };
  });
}

function NotChecked({ rules, fmt }: { rules: readonly RuleNotChecked[]; fmt: Formatter }) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <h3 className={GROUP_LABEL_CLASS}>Rules not checked</h3>
      <ul aria-label="Rules not checked" className="flex flex-col gap-2">
        {byReason(rules).map(({ reason, titles }) => (
          <li key={reason.text} className="max-w-prose">
            {titles}.{' '}
            <span className="text-muted">
              <ReasonText reason={reason} fmt={fmt} />
            </span>
            {reason.link && <InlineLink {...reason.link} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What Financial health's rules find: the most important first, then those not checked. */
export function FinancialInsights({ health, fmt }: HealthProps): ReactElement {
  const leading = leadingInsights(health);
  const { insights, notChecked, thresholdsVersion } = health;
  const others = insights.length - leading.length;
  return (
    <SectionCard name="Financial insights" frame="ledger">
      <div className="flex flex-col gap-6">
        {leading.length === 0 ? (
          <p>No rule found anything to report over this Period.</p>
        ) : (
          <InsightList insights={leading} health={health} fmt={fmt} />
        )}
        {others > 0 && (
          <p className="text-sm text-muted">
            {others} more {others === 1 ? 'stands' : 'stand'} in {others === 1 ? 'its' : 'their'}{' '}
            dimension below.
          </p>
        )}
        {notChecked.length > 0 && <NotChecked rules={notChecked} fmt={fmt} />}
        <p className="max-w-prose text-xs text-muted">
          Fixed rules read the Financial indicators. Their thresholds, version {thresholdsVersion},
          are heuristics of this app, not financial standards.
        </p>
      </div>
    </SectionCard>
  );
}

/** A dimension's own Financial insights, those that do not lead the page; nothing without one. */
export function DimensionInsights({
  health,
  dimension,
  fmt,
}: HealthProps & { dimension: DimensionId }): ReactElement | null {
  const insights = dimensionInsights(health, dimension);
  if (insights.length === 0) return null;
  return (
    <div className="mt-6">
      <InsightList insights={insights} health={health} fmt={fmt} />
    </div>
  );
}
