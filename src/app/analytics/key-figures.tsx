import Link from 'next/link';
import { KEY_FIGURE_AMOUNT_CLASS, PLACEHOLDER_CLASS, TITLE_ROW_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { KEY_FIGURES, type AnalyticsKeyFigures, type KeyFigure } from '@/server/services/analytics';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { FigureSparklineMark } from './figure-sparkline-mark';
import { ChangeLine } from './key-figure-change';
import { UnconvertedNote } from './section';

/**
 * The four figures as one ruled row, like the head of a ledger: no tiles, a rule above and below,
 * and a hairline between figures. One row from `lg` up; a 2×2 grid below, ruled across its middle.
 */
const ROW_CLASS = 'grid min-w-0 grid-cols-2 border-y border-rule lg:grid-cols-4';
/**
 * One figure: its change line and sparkline stack under the amount. The first column starts on
 * the page's edge, flush with the statement below; the others sit a gutter in from their rule.
 */
const FIGURE_CLASS = [
  'flex min-w-0 flex-col gap-1 border-rule px-3 py-4 sm:px-5',
  // Counted by type: the row's hidden heading (or "Loading") is a sibling, but never a figure.
  // Phones and tablets: two columns, the second ruled off, the second row ruled from the first.
  'max-lg:nth-of-type-[odd]:pl-0 max-lg:nth-of-type-[even]:border-l max-lg:nth-of-type-[n+3]:border-t',
  // Wide: four columns, each after the first ruled off.
  'lg:first-of-type:pl-0 lg:not-first-of-type:border-l',
].join(' ');

const PLACEHOLDER_LABELS = ['Net worth', 'Income', 'Expense', 'Profit'] as const;

/** Key figures while they load: the ruled row, each figure its label over a quiet block. */
export function KeyFiguresPlaceholder() {
  return (
    <section aria-label={KEY_FIGURES} aria-busy="true" className={ROW_CLASS}>
      <span className="sr-only">Loading</span>
      {PLACEHOLDER_LABELS.map((label) => (
        <div key={label} className={FIGURE_CLASS}>
          <h3 className="font-medium">{label}</h3>
          <div className={`${PLACEHOLDER_CLASS} mt-2 h-9 w-2/3`} />
        </div>
      ))}
    </section>
  );
}

interface FigureCellProps {
  figure: KeyFigure;
  fmt: Formatter;
}

/**
 * One figure in the row: its label with when it stands top right, then its amount opening what is
 * behind it, its change as a %, and its smooth sparkline at the foot.
 */
function FigureCell({ figure, fmt }: FigureCellProps) {
  return (
    <section aria-label={figure.label} className={FIGURE_CLASS}>
      <div className={`${TITLE_ROW_CLASS} items-baseline`}>
        <h3 className="font-medium">{figure.label}</h3>
        {!figure.isEmpty && <p className="text-sm text-muted">{figure.caption}</p>}
      </div>
      {figure.isEmpty ? (
        <p className="mt-2 text-sm text-muted">Nothing to show yet: no Account holds money.</p>
      ) : (
        <>
          <Link
            href={figure.href}
            className={`${KEY_FIGURE_AMOUNT_CLASS} mt-2 hover:underline ${figure.value < 0 ? 'text-negative' : ''}`}
          >
            {fmt.amount(figure.value, { currency: BASE_CURRENCY, isWhole: true })}
          </Link>
          {figure.change && (
            <ChangeLine change={figure.change} fmt={fmt} isPercentOnly isLabelHidden />
          )}
        </>
      )}
      {!figure.isEmpty && <FigureSparklineMark points={figure.sparkline} />}
      {figure.unconverted.count > 0 && <UnconvertedNote {...figure.unconverted} />}
    </section>
  );
}

interface KeyFiguresSectionProps {
  keyFigures: Promise<AnalyticsKeyFigures>;
  fmt: Formatter;
}

/**
 * Analytics' Key figures, once they arrive: Net worth today, then Income, Expense and Profit
 * over the current interval to date, in one ruled row, each amount opening what is behind it.
 */
export async function KeyFiguresSection({ keyFigures, fmt }: KeyFiguresSectionProps) {
  const { figures } = await keyFigures;
  return (
    <section aria-labelledby="key-figures-title" className={ROW_CLASS}>
      <h2 id="key-figures-title" className="sr-only">
        {KEY_FIGURES}
      </h2>
      {figures.map((figure) => (
        <FigureCell key={figure.id} figure={figure} fmt={fmt} />
      ))}
    </section>
  );
}
