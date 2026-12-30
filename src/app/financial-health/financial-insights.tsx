import type { ReactElement } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GoLink } from '@/components/links';
import { BADGE_CLASS, type BadgeTone, GROUP_LABEL_CLASS } from '@/components/surface';
import type { Assessment } from '@/lib/financial-health/indicator';
import type { ToldInsight } from '@/lib/financial-health/register';
import { ASSESSMENT_WORDS, CONFIDENCE_WORDS } from '@/lib/financial-health/words';
import { ConfidencePart, Part } from './detail-parts';
import { FigureText } from './figure';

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
  /** Told inside another: its title stands a level lower. */
  isCause?: boolean;
}

/**
 * What an insight that rests on no indicator says of its data and of what it assumes. Any other's
 * is its indicators' own, told on their rows.
 */
export function InsightDetails({ insight }: Pick<InsightProps, 'insight'>): ReactElement {
  const fmt = useFormatter();
  const { confidence, assumptions } = insight;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <ConfidencePart confidence={confidence} fmt={fmt} />
      <Part title="Assumptions">
        <ul className="flex flex-col gap-1">
          {assumptions.map((assumption) => (
            <li key={assumption}>{assumption}</li>
          ))}
        </ul>
      </Part>
    </div>
  );
}

/** One Financial insight: its assessment in words, what it finds, its condition and its data. */
function Insight({ insight, partOf, isCause = false }: InsightProps) {
  const fmt = useFormatter();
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
      {causes.length > 0 && (
        <div className="mt-2 flex flex-col gap-3 border-l border-rule pl-4">
          <p className={GROUP_LABEL_CLASS}>Told with it</p>
          <ol aria-label={`Told with ${title}`} className="flex flex-col gap-6">
            {causes.map((cause) => (
              <Insight key={cause.rule} insight={cause} partOf={title} isCause />
            ))}
          </ol>
        </div>
      )}
    </li>
  );
}

/** The Financial insights a row of the register tells, the most important first. */
export function InsightList({ told }: { told: readonly ToldInsight[] }): ReactElement {
  return (
    <ol
      aria-label="Financial insights"
      className="flex flex-col divide-y divide-rule rounded-md bg-sunken p-3 text-sm *:py-4 *:first:pt-0 *:last:pb-0"
    >
      {told.map(({ insight, partOf }) => (
        <Insight key={insight.rule} insight={insight} partOf={partOf} />
      ))}
    </ol>
  );
}
