import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { Fact, Facts } from '@/components/facts';
import { useFormatter } from '@/components/formatter-provider';
import { GoLink } from '@/components/links';
import { BADGE_CLASS, type BadgeTone, GROUP_LABEL_CLASS } from '@/components/surface';
import { confidenceBeyond } from '@/lib/financial-health/data-doubts';
import type { Assessment, FinancialIndicator } from '@/lib/financial-health/indicator';
import type { ToldInsight } from '@/lib/financial-health/register';
import { ASSESSMENT_WORDS, CONFIDENCE_WORDS } from '@/lib/financial-health/words';
import { ConfidencePart, Part } from './detail-parts';
import { Figure, FigureText } from './figure';

const BADGE_TONE: Record<Assessment, BadgeTone> = {
  positive: 'positive',
  neutral: 'neutral',
  toWatch: 'warning',
};

export function AssessmentBadge({ assessment }: { assessment: Assessment }): ReactElement {
  return (
    <span className={`${BADGE_CLASS[BADGE_TONE[assessment]]} whitespace-nowrap`}>
      {ASSESSMENT_WORDS[assessment]}
    </span>
  );
}

interface InsightProps extends ToldInsight {
  /** The indicator of the row it is told on, which says its own Data confidence; null with none. */
  beside: FinancialIndicator | null;
  /** Every indicator of the page, to find those it rests on. */
  indicators: readonly FinancialIndicator[];
  /** Told inside another: its title stands a level lower. */
  isCause?: boolean;
}

/** The figures an insight rests on, its Data confidence and what it assumes, folded away. */
function InsightDetails({ insight, beside, indicators, isCause = false }: InsightProps) {
  const fmt = useFormatter();
  const { indicatorIds, assumptions, title } = insight;
  const { confidence, isCut } = confidenceBeyond(insight.confidence, beside);
  const heading = isCause ? 'h5' : 'h4';
  const restsOn = indicators.filter(({ id }) => indicatorIds.includes(id));
  return (
    <details className="text-sm">
      <summary className="touch-target cursor-pointer text-muted">
        What it rests on<span className="sr-only">: {title}</span>
      </summary>
      <div className="mt-3 flex flex-col gap-4">
        {restsOn.length > 0 && (
          <Facts label="Financial indicators">
            {restsOn.map(({ id, label, value, href }) => (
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
        <ConfidencePart confidence={confidence} heading={heading} fmt={fmt}>
          {isCut && beside && (
            <p className="text-muted">See also the reasons given for {beside.label}, below.</p>
          )}
        </ConfidencePart>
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
  const fmt = useFormatter();
  const { insight, partOf, beside, indicators, isCause = false } = props;
  const { rule, title, message, assessment, confidence, condition, links, causes } = insight;
  const Heading = isCause ? 'h4' : 'h3';
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Heading className="font-medium">{title}</Heading>
        <AssessmentBadge assessment={assessment} />
        {confidence.level === 'partial' && (
          <span className={BADGE_CLASS.warning}>{CONFIDENCE_WORDS.partial} data</span>
        )}
      </div>
      {partOf !== null && !isCause && (
        <p className="text-xs text-muted">Part of what caused “{partOf}”.</p>
      )}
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
          <ol aria-label={`Told with ${title}`} className="flex flex-col gap-6">
            {causes.map((cause) => (
              <Insight
                key={cause.rule}
                insight={cause}
                partOf={title}
                beside={beside}
                indicators={indicators}
                isCause
              />
            ))}
          </ol>
        </div>
      )}
    </li>
  );
}

/** The Financial insights a row of the register tells, the most important first. */
export function InsightList({
  told,
  beside,
  indicators,
}: {
  told: readonly ToldInsight[];
  beside: FinancialIndicator | null;
  indicators: readonly FinancialIndicator[];
}): ReactElement {
  return (
    <ol
      aria-label="Financial insights"
      className="flex flex-col divide-y divide-rule rounded-md bg-sunken p-3 text-sm *:py-4 *:first:pt-0 *:last:pb-0"
    >
      {told.map(({ insight, partOf }) => (
        <Insight key={insight.rule} {...{ insight, partOf, beside, indicators }} />
      ))}
    </ol>
  );
}
