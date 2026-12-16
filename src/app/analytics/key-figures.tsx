import Link from 'next/link';
import { KEY_FIGURE_AMOUNT_CLASS, PLACEHOLDER_CLASS, TITLE_ROW_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { KEY_FIGURES, type AnalyticsKeyFigures, type KeyFigure } from '@/server/services/analytics';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { FigureSparklineMark } from './figure-sparkline-mark';
import { ChangeLine } from './key-figure-change';
import { UnconvertedNote } from './section';

/**
 * The two figures as one ruled row, like the head of a ledger: no tiles, a rule above and below,
 * and a hairline between them, side by side at every width.
 */
const ROW_CLASS = 'grid min-w-0 grid-cols-2 border-y border-rule';
/**
 * One figure: its change line and sparkline stack under the amount. The first starts on the page's
 * edge, flush with the statement below; the second sits a gutter in from its rule. Counted by
 * type: the row's hidden heading (or "Loading") is a sibling, but never a figure.
 */
const FIGURE_CLASS =
  'flex min-w-0 flex-col gap-1 border-rule px-3 py-4 first-of-type:pl-0 not-first-of-type:border-l sm:px-5';

const PLACEHOLDER_LABELS = ['Net worth', 'Net cash flow'] as const;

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
 * behind it, its change in the Base currency and as a % (Net worth's noted as including currency moves and Real Estate Valuations), and
 * its smooth sparkline at the foot.
 */
function FigureCell({ figure, fmt }: FigureCellProps) {
  return (
    // A group, not a landmark: the Net cash flow Card below is the region of that name.
    <div role="group" aria-label={figure.label} className={FIGURE_CLASS}>
      <div className={`${TITLE_ROW_CLASS} items-baseline`}>
        <h3 className="font-medium">{figure.label}</h3>
        {!figure.isEmpty && <p className="text-sm text-muted">{figure.caption}</p>}
      </div>
      {figure.isEmpty ? (
        <p className="mt-2 text-sm text-muted">No Account holds money yet.</p>
      ) : (
        <>
          {/* A flow below zero is `negative`; Net worth is a balance, stated in ink (ADR-0044). */}
          <Link
            href={figure.href}
            className={`${KEY_FIGURE_AMOUNT_CLASS} touch-target mt-2 hover:underline ${figure.id !== 'netWorth' && figure.value < 0 ? 'text-negative' : ''}`}
          >
            {fmt.amount(figure.value, { currency: BASE_CURRENCY, isWhole: true })}
          </Link>
          {/* Net worth's caption says "Today", so its line names the day it is compared with. */}
          {figure.change && (
            <ChangeLine change={figure.change} fmt={fmt} isLabelHidden={figure.id !== 'netWorth'} />
          )}
          {/* Where its change line would stand: why there is none (ADR-0032). */}
          {!figure.change && figure.changeNote && (
            <p className="text-sm text-muted">{figure.changeNote}</p>
          )}
          {figure.change && figure.id === 'netWorth' && (
            // Net worth moves with FX rates and Valuations even when no money moves (GLOSSARY: Net
            // worth).
            <p className="text-sm text-muted">
              Includes currency moves and Real Estate Valuations.
            </p>
          )}
        </>
      )}
      {!figure.isEmpty && (
        <FigureSparklineMark
          points={figure.sparkline}
          // Net worth's points are balances at moments: from the Period's start to today.
          ends={
            figure.id === 'netWorth' && figure.sparkline[0]
              ? [figure.sparkline[0].label, 'Today']
              : undefined
          }
        />
      )}
      {figure.unconverted.count > 0 && <UnconvertedNote {...figure.unconverted} />}
    </div>
  );
}

interface KeyFiguresSectionProps {
  keyFigures: Promise<AnalyticsKeyFigures>;
  fmt: Formatter;
}

/**
 * Analytics' Key figures, once they arrive: Net worth today, then Net cash flow over the Period,
 * in one ruled row, each amount opening what is behind it. Income, Expense and Profit are the
 * statement's rows below.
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
