import type { ReactElement } from 'react';
import { KeyFigure, KeyFigures } from '@/components/key-figures';
import { BADGE_CLASS } from '@/components/surface';
import {
  type FinancialHealth,
  type FinancialIndicator,
  keyIndicators,
} from '@/lib/financial-health/indicator';
import { CONFIDENCE_WORDS, referenceLine } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';
import { IndicatorChangeLine, IndicatorFigure } from './indicator-figures';

/** Under a key indicator: the days it reads, its Data confidence when Partial, then its change. */
function KeyIndicatorDetail({ indicator, fmt }: { indicator: FinancialIndicator; fmt: Formatter }) {
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="text-muted tabular-nums">{referenceLine(indicator.reference, fmt)}</span>
      {indicator.confidence.level === 'partial' && (
        <span className={BADGE_CLASS.warning}>{CONFIDENCE_WORDS.partial} data</span>
      )}
      <span>
        <IndicatorChangeLine indicator={indicator} fmt={fmt} />
      </span>
    </span>
  );
}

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
            detail={<KeyIndicatorDetail indicator={indicator} fmt={fmt} />}
          >
            <IndicatorFigure indicator={indicator} fmt={fmt} />
          </KeyFigure>
        ))}
      </KeyFigures>
    </section>
  );
}
