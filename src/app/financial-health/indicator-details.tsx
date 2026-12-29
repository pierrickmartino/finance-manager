import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { GoLink } from '@/components/links';
import {
  type Calculation,
  doubtsOfChange,
  type FinancialIndicator,
} from '@/lib/financial-health/indicator';
import { referenceWords } from '@/lib/financial-health/words';
import { ConfidencePart, Part } from './detail-parts';
import { Figure } from './figure';

/** The figures the indicator is worked out from, each opening its data. */
function Inputs({ inputs }: Pick<Calculation, 'inputs'>): ReactElement {
  const fmt = useFormatter();
  return (
    <dl aria-label="Inputs" className="mt-1 divide-y divide-rule border-y border-rule">
      {inputs.map(({ id, label, value, href }) => (
        <div key={id} className="flex items-baseline justify-between gap-4 py-1.5">
          <dt className="min-w-0 text-ink-soft">{label}</dt>
          <dd className="whitespace-nowrap tabular-nums">
            {value === null ? (
              <span className="text-muted">Unavailable</span>
            ) : (
              <FigureLink href={href ?? null}>
                <Figure value={value} fmt={fmt} />
              </FigureLink>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The days it reads, then what its change is compared with, or why there is none. */
function Dates({ indicator }: { indicator: FinancialIndicator }): ReactElement {
  const fmt = useFormatter();
  const { reference, change, comparisonNote } = indicator;
  const { name, dates } = referenceWords(reference, fmt);
  return (
    <Part title="Dates">
      <p className="tabular-nums">{reference.kind === 'date' ? name : `${name}, ${dates}`}</p>
      {change && <p className="text-muted">Change {change.label}</p>}
      {!change && comparisonNote && <p className="text-muted">{comparisonNote}</p>}
    </Part>
  );
}

/** How an indicator is worked out: its formula and inputs, its dates, confidence and limits. */
export function IndicatorDetails({ indicator }: { indicator: FinancialIndicator }): ReactElement {
  const fmt = useFormatter();
  const { label, description, calculation, confidence, links } = indicator;
  const doubts = doubtsOfChange(indicator);
  return (
    <div
      role="group"
      aria-label={`How ${label} is worked out`}
      className="flex flex-col gap-4 text-sm"
    >
      <p className="text-pretty text-ink-soft">{description}</p>
      <Part title="Formula">
        <p>{calculation.formula}</p>
        {calculation.inputs.length > 0 && <Inputs inputs={calculation.inputs} />}
      </Part>
      <Dates indicator={indicator} />
      <ConfidencePart confidence={confidence} fmt={fmt} />
      {doubts && (
        <ConfidencePart title="Data confidence of the change" confidence={doubts} fmt={fmt} />
      )}
      {calculation.limits.length > 0 && (
        <Part title="Limits">
          <ul className="flex flex-col gap-1">
            {calculation.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </Part>
      )}
      {links.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-2">
          {links.map(({ label: words, href }) => (
            <GoLink key={href} href={href}>
              {words}
            </GoLink>
          ))}
        </p>
      )}
    </div>
  );
}
