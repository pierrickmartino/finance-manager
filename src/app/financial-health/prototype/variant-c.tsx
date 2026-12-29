'use client';
// PROTOTYPE: throwaway. See README.md.
import type { ReactNode } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { SECTION_TITLE_CLASS, STATEMENT_HEADLINE_CLASS } from '@/components/surface';
import { type DimensionId, dimensionOf } from '@/lib/financial-health/indicator';
import { referenceWords } from '@/lib/financial-health/words';
import { NetWorthBridgeChart } from '../dimensions/net-worth-bridge';
import { OtherBalanceCausesList } from '../dimensions/other-balance-causes';
import { CategoryChangesChart } from '../dimensions/category-changes';
import { Figure, FigureText } from '../figure';
import { MonthlyChart } from '../monthly-chart';
import {
  allInsights,
  AssessmentBadge,
  Change,
  chfOf,
  Foot,
  Value,
  type VariantProps,
  Working,
} from './parts';

interface Segment {
  label: string;
  amount: number;
  href: string | null;
  tone: string;
}

/**
 * Two beams, one geometry: what came in split into spent and kept, then what is owned split into
 * owed and own. The Profit rate and the Debt-to-asset ratio are lengths; every other indicator
 * hangs under the part it is about, with its findings. What moved Net worth joins the two.
 */
export function VariantC({ health }: VariantProps) {
  const income = chfOf(health, 'profit', 'income');
  const expense = chfOf(health, 'profit', 'expense');
  const profit = chfOf(health, 'profit');
  const debt = chfOf(health, 'debtToAssetRatio', 'debt') ?? chfOf(health, 'outstandingBalance');
  const netWorth = chfOf(health, 'netWorth');
  const { netWorthBridge, grossAssets, otherBalanceCauses } = dimensionOf(health, 'wealth');
  const profitability = dimensionOf(health, 'profitability');
  const spending = dimensionOf(health, 'spendingStructure');
  return (
    <div className="flex min-w-0 flex-col gap-14 pb-20">
      <section aria-label="Over the Period" className="flex flex-col gap-6">
        <h2 className={SECTION_TITLE_CLASS}>Over the Period</h2>
        {income && expense && profit && (
          <Beams
            rows={[
              [{ label: 'Income', ...income, tone: 'bg-ramp-2' }],
              [
                {
                  label: 'Expense',
                  ...expense,
                  amount: Math.abs(expense.amount),
                  tone: 'bg-ramp-4',
                },
                {
                  label: profit.amount < 0 ? 'Loss' : 'Profit',
                  ...profit,
                  tone: profit.amount < 0 ? 'bg-ramp-below' : 'bg-ramp-1',
                },
              ],
            ]}
          />
        )}
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-3">
          <Column health={health} id="incomeStability" title="What comes in" />
          <Column health={health} id="spendingStructure" title="What goes out" />
          <Column health={health} id="profitability" title="What is left" />
        </div>
        <Drawings label="Months and Categories">
          <MonthlyChart
            title="Income per month"
            months={dimensionOf(health, 'incomeStability').monthlyIncome}
            words={{ above: 'Income', below: 'Negative Income' }}
          />
          <MonthlyChart
            title="Profit per month"
            months={profitability.monthlyProfit}
            words={{ above: 'Profit', below: 'Loss' }}
          />
          <CategoryChangesChart changes={spending.categoryChanges} />
        </Drawings>
      </section>

      {netWorthBridge && (
        <section aria-label="Into Net worth" className="flex flex-col gap-6">
          <h2 className={SECTION_TITLE_CLASS}>Into Net worth</h2>
          <NetWorthBridgeChart bridge={netWorthBridge} />
          {otherBalanceCauses && <OtherBalanceCausesList traced={otherBalanceCauses} />}
        </section>
      )}

      <section aria-label="Today" className="flex flex-col gap-6">
        <h2 className={SECTION_TITLE_CLASS}>Today</h2>
        {grossAssets && netWorth && (
          <Beams
            rows={[
              grossAssets.parts
                .filter(({ amount }) => amount !== 0)
                .map(({ label, amount }, index) => ({
                  label,
                  amount,
                  href: null,
                  tone: ['bg-ramp-1', 'bg-ramp-2', 'bg-ramp-3'][index]!,
                })),
              [
                ...(debt && debt.amount !== 0
                  ? [
                      {
                        label: 'Debt',
                        ...debt,
                        amount: Math.abs(debt.amount),
                        tone: 'bg-ramp-below',
                      },
                    ]
                  : []),
                { label: 'Net worth', ...netWorth, tone: 'bg-ramp-1' },
              ],
            ]}
          />
        )}
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-3">
          <Column health={health} id="liquidity" title="What is within reach" />
          <Column health={health} id="debt" title="What is owed" />
          <Column health={health} id="wealth" title="What is owned" />
        </div>
      </section>
      <Foot health={health} />
    </div>
  );
}

/** Two rows on one scale, so a part of the second is read against the whole of the first. */
function Beams({ rows }: { rows: readonly (readonly Segment[])[] }) {
  const fmt = useFormatter();
  const sum = (row: readonly Segment[]) =>
    row.reduce((total, { amount }) => total + Math.max(amount, 0), 0);
  const scale = Math.max(...rows.map(sum)) || 1;
  return (
    <div className="flex flex-col gap-4">
      {rows.map((row) => (
        <div key={row.map(({ label }) => label).join()} className="flex flex-col gap-2">
          <div aria-hidden className="flex h-10">
            {row.map(({ label, amount, tone }) => (
              <span
                key={label}
                className={`${tone} border-r-2 border-paper last:border-r-0`}
                style={{ width: `${(Math.max(amount, 0) / scale) * 100}%` }}
              />
            ))}
          </div>
          <dl className="flex flex-wrap justify-between gap-x-8 gap-y-2">
            {row.map(({ label, amount, href, tone }) => (
              <div key={label} className="flex flex-col">
                <dt className="flex items-center gap-2 text-sm text-ink-soft">
                  <span aria-hidden className={`size-2.5 rounded-sm ${tone}`} />
                  {label}
                  <span className="text-muted tabular-nums">
                    {fmt.percent(amount / (sum(rows[0]!) || 1))}
                  </span>
                </dt>
                <dd className={STATEMENT_HEADLINE_CLASS}>
                  <FigureLink href={href}>
                    <Figure value={{ unit: 'chf', amount }} fmt={fmt} />
                  </FigureLink>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

function Drawings({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="border-y border-rule">
      <summary className="cursor-pointer py-3 text-sm font-medium">{label}</summary>
      <div className="flex flex-col gap-8 pt-2 pb-6">{children}</div>
    </details>
  );
}

/** One dimension under the part of the beam it is about: its findings, then its indicators. */
function Column({ health, id, title }: VariantProps & { id: DimensionId; title: string }) {
  const fmt = useFormatter();
  const { label, indicators } = dimensionOf(health, id);
  const insights = allInsights(health).filter(({ dimension }) => dimension === id);
  if (indicators.length === 0) return null;
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-3">
      <h3>
        <span className="font-medium">{title}</span>{' '}
        <span className="text-xs text-muted">{label}</span>
      </h3>
      {insights.map((one) => (
        <div key={one.rule} className="flex flex-col gap-1 rounded-md bg-sunken p-3 text-sm">
          <p className="flex flex-wrap items-center justify-between gap-2 font-medium">
            {one.title} <AssessmentBadge assessment={one.assessment} />
          </p>
          <p className="text-pretty text-ink-soft">
            <FigureText text={one.message} fmt={fmt} />
          </p>
        </div>
      ))}
      <ul className="divide-y divide-rule border-y border-rule text-sm">
        {indicators.map((one) => (
          <li key={one.id}>
            <details>
              <summary className="cursor-pointer py-2 hover:bg-sunken">
                <span className="inline-grid w-[calc(100%-2rem)] align-top grid-cols-[minmax(0,1fr)_auto] gap-x-4">
                  <span>{one.label}</span>
                  <span className="text-right font-medium tabular-nums">
                    <Value indicator={one} />
                  </span>
                  <span className="text-xs text-muted">
                    {referenceWords(one.reference, fmt).name}
                  </span>
                  <span className="text-right text-xs tabular-nums">
                    <Change indicator={one} />
                  </span>
                </span>
              </summary>
              <div className="flex flex-col gap-4 pt-1 pb-4">
                <p className="text-ink-soft">{one.description}</p>
                <Working indicator={one} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
