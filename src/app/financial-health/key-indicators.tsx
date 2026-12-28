import type { ReactElement } from 'react';
import { KeyFigure, KeyFigures } from '@/components/key-figures';
import { type FinancialHealth, keyIndicators } from '@/lib/financial-health/indicator';
import type { Formatter } from '@/lib/format';
import { IndicatorChangeLine, IndicatorFigure } from './indicator-figures';

/** The key indicator row: one Financial indicator per dimension, in the dimensions' order. */
export function KeyIndicators({
  health,
  fmt,
}: {
  health: FinancialHealth;
  fmt: Formatter;
}): ReactElement {
  return (
    <section aria-label="Key indicators">
      <h2 className="sr-only">Key indicators</h2>
      <KeyFigures>
        {keyIndicators(health).map((indicator) => (
          <KeyFigure
            key={indicator.id}
            id={`key-${indicator.id}`}
            label={indicator.label}
            detail={<IndicatorChangeLine indicator={indicator} fmt={fmt} />}
          >
            <IndicatorFigure indicator={indicator} fmt={fmt} />
          </KeyFigure>
        ))}
      </KeyFigures>
    </section>
  );
}
