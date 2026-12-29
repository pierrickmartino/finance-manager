'use client';
// PROTOTYPE: throwaway. See README.md.
import type { ReactNode } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { GoLink } from '@/components/links';
import { GROUP_LABEL_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import {
  type Assessment,
  type DimensionId,
  type FinancialHealth,
  type IndicatorValue,
  dimensionOf,
} from '@/lib/financial-health/indicator';
import type { FinancialInsight } from '@/lib/financial-health/insight';
import { ConfidencePart } from '../detail-parts';
import { Figure, FigureText } from '../figure';
import {
  allIndicators,
  allInsights,
  beforeAndNow,
  Change,
  Foot,
  Value,
  type VariantProps,
} from './parts';

const GROUPS: readonly { assessment: Assessment; label: string }[] = [
  { assessment: 'toWatch', label: 'To watch' },
  { assessment: 'neutral', label: 'Neutral' },
  { assessment: 'positive', label: 'Positive' },
];

/** How many Categories a finding on their increase draws. */
const DRAWN_CATEGORIES = 3;

interface Props extends VariantProps {
  /** Each dimension as the page draws it now, for the appendix. */
  bodies: Record<DimensionId, ReactNode>;
}

/** The findings lead, each beside its evidence; the figures behind them are an appendix. */
export function VariantB({ health, bodies }: Props) {
  const told = new Set(allInsights(health).map(({ dimension }) => dimension));
  const quiet = health.dimensions.filter(
    ({ id, indicators }) => !told.has(id) && indicators.length > 0,
  );
  return (
    <div className="flex min-w-0 flex-col gap-10 pb-20">
      {health.insights.length === 0 && <p>No rule found anything to report over this Period.</p>}
      {GROUPS.map(({ assessment, label }) => {
        const insights = health.insights.filter((one) => one.assessment === assessment);
        if (insights.length === 0) return null;
        return (
          <section
            key={assessment}
            aria-label={label}
            className="grid gap-x-10 gap-y-4 border-t border-rule pt-4 lg:grid-cols-[8rem_minmax(0,1fr)]"
          >
            <h2
              className={`text-sm font-medium ${assessment === 'toWatch' ? 'text-warning' : 'text-ink-soft'}`}
            >
              {label} <span className="tabular-nums">{insights.length}</span>
            </h2>
            <ol className="flex flex-col gap-10">
              {insights.map((insight) => (
                <Finding key={insight.rule} insight={insight} health={health} />
              ))}
            </ol>
          </section>
        );
      })}

      {quiet.length > 0 && (
        <section
          aria-label="Nothing found"
          className="grid gap-x-10 gap-y-4 border-t border-rule pt-4 lg:grid-cols-[8rem_minmax(0,1fr)]"
        >
          <h2 className="text-sm font-medium text-ink-soft">Nothing found</h2>
          <ul className="grid gap-x-10 gap-y-4 sm:grid-cols-3">
            {quiet.map(({ id, label, indicators, keyIndicatorId }) => {
              const key = indicators.find((one) => one.id === keyIndicatorId) ?? indicators[0]!;
              return (
                <li key={id} className="flex flex-col gap-0.5">
                  <span className={GROUP_LABEL_CLASS}>{label}</span>
                  <span className="text-lg tabular-nums">
                    <Value indicator={key} />
                  </span>
                  <span className="text-xs text-muted">{key.label}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-label="Every figure" className="flex flex-col gap-3">
        <h2 className={SECTION_TITLE_CLASS}>Every figure</h2>
        <div className="divide-y divide-rule border-y border-rule">
          {health.dimensions
            .filter(({ indicators }) => indicators.length > 0)
            .map(({ id, label, indicators }) => (
              <details key={id} className="group">
                <summary className="cursor-pointer py-3 text-sm hover:bg-sunken">
                  <span className="inline-grid w-[calc(100%-2rem)] align-top grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 sm:grid-cols-[13rem_minmax(0,1fr)_auto]">
                    <span className="font-medium">{label}</span>
                    <span className="truncate text-muted max-sm:hidden">
                      {indicators.map((one) => one.label).join(', ')}
                    </span>
                    <span className="pr-2 text-xs text-muted">
                      <span className="group-open:hidden">Show {indicators.length}</span>
                      <span className="hidden group-open:inline">Hide</span>
                    </span>
                  </span>
                </summary>
                <div className="pt-2 pb-8">{bodies[id]}</div>
              </details>
            ))}
        </div>
      </section>
      <Foot health={health} />
    </div>
  );
}

function Finding({ insight, health }: { insight: FinancialInsight; health: FinancialHealth }) {
  const fmt = useFormatter();
  return (
    <li className="grid gap-x-12 gap-y-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col gap-2">
        <h3 className="font-display text-xl leading-snug tracking-tight">{insight.title}</h3>
        <p className="max-w-prose text-pretty">
          <FigureText text={insight.message} fmt={fmt} />
        </p>
        {insight.causes.map((cause) => (
          <p key={cause.rule} className="max-w-prose text-sm text-pretty text-ink-soft">
            <span className="font-medium text-ink">{cause.title}.</span>{' '}
            <FigureText text={cause.message} fmt={fmt} />
          </p>
        ))}
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Why this is told</summary>
          <div className="mt-2 flex max-w-prose flex-col gap-3">
            <p>
              Rule {insight.rule}. <FigureText text={insight.condition} fmt={fmt} />
            </p>
            <ConfidencePart confidence={insight.confidence} heading="h4" fmt={fmt} />
            <ul className="flex flex-col gap-1 text-ink-soft">
              {insight.assumptions.map((one) => (
                <li key={one}>{one}</li>
              ))}
            </ul>
            {insight.links.map(({ label, href }) => (
              <GoLink key={href} href={href}>
                {label}
              </GoLink>
            ))}
          </div>
        </details>
      </div>
      <Evidence insight={insight} health={health} />
    </li>
  );
}

/** The figures a finding rests on: before over now, on one scale, when there is a before. */
function Evidence({ insight, health }: { insight: FinancialInsight; health: FinancialHealth }) {
  const ids = [insight, ...insight.causes].flatMap(({ indicatorIds }) => [...indicatorIds]);
  const indicators = allIndicators(health).filter(({ id }) => ids.includes(id));
  if (insight.rule === 'FH-014') {
    const { increases } = dimensionOf(health, 'spendingStructure').yearlyCategoryIncreases;
    const words = insight.message.filter((part) => typeof part === 'string').join('');
    const drawn = increases.filter(({ label }) => words.includes(label)).slice(0, DRAWN_CATEGORIES);
    const scale = Math.max(...drawn.map(({ now }) => now));
    return (
      <div className="flex flex-col gap-5">
        {drawn.map(({ key, label, earlier, now, href }) => (
          <Pair
            key={key}
            label={label}
            earlier={{ unit: 'chf', amount: earlier }}
            now={{ unit: 'chf', amount: now }}
            href={href}
            scale={scale}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {indicators.map((one) => (
        <Pair
          key={one.id}
          label={one.label}
          {...beforeAndNow(one)}
          href={one.href}
          change={<Change indicator={one} />}
        />
      ))}
    </div>
  );
}

interface PairProps {
  label: string;
  earlier: IndicatorValue | null;
  now: IndicatorValue | null;
  href: string | null;
  change?: ReactNode;
  scale?: number;
}

const amountOf = (value: IndicatorValue | null) =>
  value && value.unit !== 'date' ? value.amount : null;

function Pair({ label, earlier, now, href, change, scale }: PairProps) {
  const fmt = useFormatter();
  const [before, after] = [amountOf(earlier), amountOf(now)];
  // A share alone is drawn against the whole; anything else needs its before, and no minus.
  const full =
    scale ?? (now?.unit === 'percent' && before === null ? 1 : Math.max(before ?? 0, after ?? 0));
  const isDrawn =
    after !== null &&
    after >= 0 &&
    (before ?? 0) >= 0 &&
    full > 0 &&
    after <= full &&
    (before !== null || now?.unit === 'percent');
  const rows = [
    ...(earlier ? [{ name: 'Before', value: earlier, amount: before, tone: 'bg-ramp-5' }] : []),
    ...(now ? [{ name: 'Now', value: now, amount: after, tone: 'bg-ramp-2' }] : []),
  ];
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-medium">{label}</span>
        {change}
      </p>
      {rows.map(({ name, value, amount, tone }) => (
        <div
          key={name}
          className="grid grid-cols-[3rem_minmax(0,1fr)_7rem] items-center gap-3 tabular-nums"
        >
          <span className="text-xs text-muted">{name}</span>
          <span aria-hidden className={`h-4 ${isDrawn ? 'bg-sunken' : ''}`}>
            {isDrawn && (
              <span
                className={`block h-full ${tone}`}
                style={{ width: `${((amount ?? 0) / full) * 100}%` }}
              />
            )}
          </span>
          <span className={`text-right ${name === 'Now' ? 'font-medium' : 'text-muted'}`}>
            {name === 'Now' ? (
              <FigureLink href={href}>
                <Figure value={value} fmt={fmt} />
              </FigureLink>
            ) : (
              <Figure value={value} fmt={fmt} />
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
