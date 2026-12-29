'use client';
// PROTOTYPE: throwaway. See README.md.
import Link from 'next/link';
import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { toneOf } from '@/app/analytics/key-figure-change';
import { useFormatter } from '@/components/formatter-provider';
import { GoLink } from '@/components/links';
import {
  BADGE_CLASS,
  GROUP_LABEL_CLASS,
  ROW_LINK_CLASS,
  TEXT_LINK_CLASS,
} from '@/components/surface';
import {
  type Assessment,
  type CalculationInputId,
  doubtsOfChange,
  type FinancialHealth,
  type FinancialIndicator,
  type HealthDimension,
} from '@/lib/financial-health/indicator';
import type { FinancialInsight } from '@/lib/financial-health/insight';
import { ASSESSMENT_WORDS, referenceWords } from '@/lib/financial-health/words';
import { directionOf } from '@/lib/reporting/change-direction';
import { ConfidencePart, Part } from '../detail-parts';
import { CategoryChangesChart } from '../dimensions/category-changes';
import { GrossAssetsStrip } from '../dimensions/gross-assets-strip';
import { NetWorthBridgeChart } from '../dimensions/net-worth-bridge';
import { OtherBalanceCausesList } from '../dimensions/other-balance-causes';
import { ChangeFigure, Figure } from '../figure';
import { MonthlyChart } from '../monthly-chart';

export interface VariantProps {
  health: FinancialHealth;
}

export const allIndicators = ({ dimensions }: FinancialHealth): FinancialIndicator[] =>
  dimensions.flatMap(({ indicators }) => [...indicators]);

/** Every insight, those told inside another included. */
export const allInsights = ({ insights }: FinancialHealth): FinancialInsight[] => {
  const withCauses = (one: FinancialInsight): FinancialInsight[] => [
    one,
    ...one.causes.flatMap(withCauses),
  ];
  return insights.flatMap(withCauses);
};

/**
 * An indicator before and now, in one unit. A growth is a % whose earlier value is the flow in CHF:
 * the flow itself is compared then, not the %.
 */
export function beforeAndNow({ value, earlier, calculation }: FinancialIndicator) {
  if (!earlier || !value || earlier.unit === value.unit) return { earlier, now: value };
  const flow = calculation.inputs.find(({ id }) => id === 'income' || id === 'expense');
  return flow?.value?.unit === earlier.unit
    ? { earlier, now: flow.value }
    : { earlier: null, now: value };
}

/** A CHF figure some indicator is worked out from, or is; null when there is none. */
export function chfOf(
  health: FinancialHealth,
  indicatorId: string,
  inputId?: CalculationInputId,
): { amount: number; href: string | null } | null {
  const indicator = allIndicators(health).find(({ id }) => id === indicatorId);
  const found = inputId
    ? indicator?.calculation.inputs.find(({ id }) => id === inputId)
    : indicator;
  if (!found?.value || found.value.unit !== 'chf') return null;
  return { amount: found.value.amount, href: found.href ?? null };
}

export function AssessmentBadge({ assessment }: { assessment: Assessment }) {
  const tone = ({ positive: 'positive', neutral: 'neutral', toWatch: 'warning' } as const)[
    assessment
  ];
  return (
    <span className={`${BADGE_CLASS[tone]} whitespace-nowrap`}>{ASSESSMENT_WORDS[assessment]}</span>
  );
}

export function Value({ indicator }: { indicator: FinancialIndicator }) {
  const fmt = useFormatter();
  if (indicator.value === null) return <span className="text-muted">Unavailable</span>;
  return (
    <FigureLink href={indicator.href}>
      <Figure value={indicator.value} fmt={fmt} />
    </FigureLink>
  );
}

/** The change alone; what it is compared with is said once, by whoever draws it. */
export function Change({ indicator: { change } }: { indicator: FinancialIndicator }) {
  const fmt = useFormatter();
  if (!change) return null;
  const { arrow, word } = directionOf(change.amount);
  const figure = (
    <span className={`whitespace-nowrap ${toneOf(change.isGood)}`}>
      <span aria-hidden>{arrow}</span>
      <span className="sr-only">{word}</span> <ChangeFigure change={change} fmt={fmt} />
    </span>
  );
  return change.href ? (
    <Link href={change.href} title={change.label} className={ROW_LINK_CLASS}>
      {figure}
    </Link>
  ) : (
    figure
  );
}

/** The indicator worked through: its inputs over its formula, then what to know about it. */
export function Working({ indicator }: { indicator: FinancialIndicator }) {
  const fmt = useFormatter();
  const { calculation, confidence, reference, change, comparisonNote, links } = indicator;
  const doubts = doubtsOfChange(indicator);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div>
        <dl className="divide-y divide-rule border-y border-rule">
          {calculation.inputs.map((input) => (
            <div key={input.id} className="flex items-baseline justify-between gap-4 py-1.5">
              <dt className="min-w-0 text-ink-soft">{input.label}</dt>
              <dd className="whitespace-nowrap tabular-nums">
                {input.value === null ? (
                  <span className="text-muted">Unavailable</span>
                ) : (
                  <FigureLink href={input.href ?? null}>
                    <Figure value={input.value} fmt={fmt} />
                  </FigureLink>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-muted">{calculation.formula}</p>
      </div>
      <Part title="Reads">
        <p className="tabular-nums">
          {referenceWords(reference, fmt).name}
          {reference.kind !== 'date' && <>, {referenceWords(reference, fmt).dates}</>}
        </p>
        {(change?.label ?? comparisonNote) && (
          <p className="text-muted">{change ? `Change ${change.label}` : comparisonNote}</p>
        )}
      </Part>
      <ConfidencePart confidence={confidence} fmt={fmt} />
      {doubts && (
        <ConfidencePart title="Data confidence of the change" confidence={doubts} fmt={fmt} />
      )}
      {calculation.limits.length > 0 && (
        <Part title="Limits">
          <ul className="flex flex-col gap-1 text-ink-soft">
            {calculation.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </Part>
      )}
      {links.map(({ label, href }) => (
        <GoLink key={href} href={href}>
          {label}
        </GoLink>
      ))}
    </div>
  );
}

/** What a dimension draws beside its indicators; null when it draws nothing. */
export function DimensionDrawing({
  dimension,
}: {
  dimension: HealthDimension;
}): ReactElement | null {
  switch (dimension.id) {
    case 'profitability':
      return (
        <MonthlyChart
          title="Profit per month"
          months={dimension.monthlyProfit}
          words={{ above: 'Profit', below: 'Loss' }}
        />
      );
    case 'incomeStability':
      return (
        <div className="flex flex-col gap-3">
          <MonthlyChart
            title="Income per month"
            months={dimension.monthlyIncome}
            words={{ above: 'Income', below: 'Negative Income' }}
          />
          <p className="text-sm">
            <Link href={dimension.incomeByCategoryHref} className={TEXT_LINK_CLASS}>
              Income by Category on Analytics
            </Link>
          </p>
        </div>
      );
    case 'spendingStructure':
      return <CategoryChangesChart changes={dimension.categoryChanges} />;
    case 'wealth':
      return (
        <div className="flex flex-col gap-6">
          {dimension.netWorthBridge && <NetWorthBridgeChart bridge={dimension.netWorthBridge} />}
          {dimension.grossAssets && <GrossAssetsStrip assets={dimension.grossAssets} />}
          {dimension.otherBalanceCauses && (
            <OtherBalanceCausesList traced={dimension.otherBalanceCauses} />
          )}
        </div>
      );
    case 'debt':
      return dimension.mortgageRisk ? (
        <GoLink href={dimension.mortgageRisk.rateStressHref}>
          Try a rate in the Rate stress test
        </GoLink>
      ) : null;
    case 'liquidity':
      return null;
  }
}

/** What the page always says at its foot, and the rules it could not check. */
export function Foot({ health }: VariantProps) {
  return (
    <div className="flex flex-col gap-3 border-t border-rule pt-4 text-xs text-muted">
      {health.notChecked.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className={GROUP_LABEL_CLASS}>Rules not checked</p>
          {health.notChecked.map(({ rule, title, reason }) => (
            <p key={rule}>
              <span className="text-ink-soft">{title}.</span> {reason.text}
            </p>
          ))}
        </div>
      )}
      <p>
        Fixed rules, thresholds version {health.thresholdsVersion}: heuristics of this app, not
        financial standards. No advice and no overall score.
      </p>
    </div>
  );
}
