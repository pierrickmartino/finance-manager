'use client';
// PROTOTYPE: throwaway. See README.md.
import { Fragment, useState, type KeyboardEvent } from 'react';
import {
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DataTable,
} from '@/components/data-table';
import { useFormatter } from '@/components/formatter-provider';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import type { FinancialIndicator, HealthDimension } from '@/lib/financial-health/indicator';
import type { FinancialInsight } from '@/lib/financial-health/insight';
import { referenceWords } from '@/lib/financial-health/words';
import { Figure, FigureText } from '../figure';
import {
  allIndicators,
  allInsights,
  AssessmentBadge,
  Change,
  DimensionDrawing,
  Foot,
  Value,
  type VariantProps,
  Working,
} from './parts';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'found', label: 'With a finding' },
  { id: 'doubt', label: 'Partial or unavailable' },
] as const;

/** One register of every indicator; the selected one is worked out in a pane that stays in view. */
export function VariantA({ health }: VariantProps) {
  const fmt = useFormatter();
  const insights = allInsights(health);
  const indicators = allIndicators(health);
  const findingsOf = ({ id }: FinancialIndicator) =>
    insights.filter(({ indicatorIds }) => indicatorIds.includes(id));

  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const matches = (one: FinancialIndicator, by: typeof filter) =>
    by === 'all' ||
    (by === 'found' ? findingsOf(one).length > 0 : one.confidence.level !== 'complete');
  const shown = indicators.filter((one) => matches(one, filter));

  const [selectedId, setSelectedId] = useState(insights[0]?.indicatorIds[0] ?? indicators[0]?.id);
  const selected = shown.find(({ id }) => id === selectedId) ?? shown[0];
  const dimension = health.dimensions.find(({ id }) => id === selected?.dimension);

  const onKeyDown = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const next = shown[shown.findIndex(({ id }) => id === selected?.id) + by];
    if (by === 0 || !next || !(event.target as HTMLElement).closest('button')) return;
    event.preventDefault();
    setSelectedId(next.id);
    document.getElementById(`register-${next.id}`)?.focus();
  };

  return (
    <div className="flex min-w-0 flex-col gap-6 pb-20">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="flex min-w-0 flex-col gap-3" onKeyDown={onKeyDown}>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`cursor-pointer border-b-2 pb-1 ${filter === id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}
              >
                {label}{' '}
                <span className="tabular-nums">
                  {indicators.filter((one) => matches(one, id)).length}
                </span>
              </button>
            ))}
          </div>
          <DataTable
            label="Financial indicators"
            empty="No Financial indicator."
            head={
              <>
                <th className={DATA_HEAD_CLASS}>Financial indicator</th>
                <th className={`${DATA_NUMBER_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>Before</th>
                <th className={DATA_NUMBER_HEAD_CLASS}>Value</th>
                <th className={`${DATA_NUMBER_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>Change</th>
              </>
            }
          >
            {health.dimensions.map(({ id, label }) => {
              const rows = shown.filter((one) => one.dimension === id);
              if (rows.length === 0) return null;
              return (
                <Fragment key={id}>
                  <tr className="bg-paper">
                    <th
                      colSpan={4}
                      scope="colgroup"
                      className={`px-3 pt-4 pb-1.5 text-left ${GROUP_LABEL_CLASS}`}
                    >
                      {label}
                    </th>
                  </tr>
                  {rows.map((one) => {
                    const isSelected = one.id === selected?.id;
                    const finding = findingsOf(one)[0];
                    return (
                      <Fragment key={one.id}>
                        <tr className={isSelected ? 'bg-accent-tint' : 'hover:bg-sunken'}>
                          <th
                            scope="row"
                            className={`${DATA_CELL_CLASS} w-full py-1.5! font-normal`}
                          >
                            <button
                              id={`register-${one.id}`}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => setSelectedId(one.id)}
                              className="flex w-full cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 text-left"
                            >
                              <span className="font-medium">{one.label}</span>
                              {one.reference.kind !== 'period' && (
                                <span className="text-xs text-muted">
                                  {referenceWords(one.reference, fmt).name}
                                </span>
                              )}
                              {finding && <AssessmentBadge assessment={finding.assessment} />}
                              {one.confidence.level === 'partial' && (
                                <span className="text-xs text-warning">Partial</span>
                              )}
                            </button>
                          </th>
                          <td
                            className={`${DATA_NUMBER_CLASS} ${DATA_WIDE_CLASS} py-1.5! text-muted`}
                          >
                            {one.earlier?.unit === one.value?.unit && one.earlier && (
                              <Figure value={one.earlier} fmt={fmt} />
                            )}
                          </td>
                          <td className={`${DATA_NUMBER_CLASS} py-1.5! font-medium`}>
                            <Value indicator={one} />
                          </td>
                          <td className={`${DATA_NUMBER_CLASS} ${DATA_WIDE_CLASS} py-1.5!`}>
                            <Change indicator={one} />
                          </td>
                        </tr>
                        {isSelected && (
                          <tr className="lg:hidden">
                            <td colSpan={4} className="px-3 py-4">
                              <Reading
                                indicator={one}
                                findings={findingsOf(one)}
                                dimension={dimension}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Fragment>
              );
            })}
          </DataTable>
        </div>
        {selected && (
          <aside
            aria-label="Selected indicator"
            className={`sticky top-16 max-h-[calc(100dvh-5rem)] overflow-y-auto p-4 max-lg:hidden ${CARD_CLASS}`}
          >
            <h2 className={SECTION_TITLE_CLASS}>{selected.label}</h2>
            <p className={`mt-2 ${HEADLINE_AMOUNT_CLASS}`}>
              <Value indicator={selected} />
            </p>
            <p className="mt-1 text-sm">
              <Change indicator={selected} />{' '}
              <span className="text-muted">{selected.change?.label}</span>
            </p>
            <div className="mt-4">
              <Reading indicator={selected} findings={findingsOf(selected)} dimension={dimension} />
            </div>
          </aside>
        )}
      </div>
      <Foot health={health} />
    </div>
  );
}

function Reading({
  indicator,
  findings,
  dimension,
}: {
  indicator: FinancialIndicator;
  findings: readonly FinancialInsight[];
  dimension: HealthDimension | undefined;
}) {
  const fmt = useFormatter();
  return (
    <div className="flex flex-col gap-4 text-sm">
      {findings.map((one) => (
        <div key={one.rule} className="flex flex-col gap-1.5 rounded-md bg-sunken p-3">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {one.title} <AssessmentBadge assessment={one.assessment} />
          </p>
          <p className="text-pretty">
            <FigureText text={one.message} fmt={fmt} />
          </p>
          <p className="text-xs text-muted">
            <FigureText text={one.condition} fmt={fmt} />
          </p>
        </div>
      ))}
      <p className="text-pretty text-ink-soft">{indicator.description}</p>
      <Working indicator={indicator} />
      {dimension && <DimensionDrawing dimension={dimension} />}
    </div>
  );
}
