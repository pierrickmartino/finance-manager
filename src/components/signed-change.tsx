import type { Formatter } from '@/lib/format';
import { directionOf } from '@/lib/reporting/change-direction';
import { percentOf } from '@/lib/reporting/percent-of';

interface SignedChangeProps {
  minor: number;
  currency: string;
  fmt: Formatter;
  /** Rounds to whole units, as Real Estate amounts are shown. */
  isWhole?: boolean;
}

/**
 * A change, signed as amounts are written: the code, then the number with its sign
 * ("CHF +250.00", "CHF -250.00"). A change is coloured by its direction; a balance never is
 * (ADR-0044, docs/design-system.md, "Signed amounts").
 */
export function SignedChange({ minor, currency, fmt, isWhole = false }: SignedChangeProps) {
  if (minor === 0) return <span className="text-muted">±0</span>;
  const tone = minor > 0 ? 'text-positive' : 'text-negative';
  const number = fmt.amount(minor, { currency, hasCurrencyCode: false, isWhole });
  return <span className={tone}>{`${currency} ${minor > 0 ? '+' : ''}${number}`}</span>;
}

interface FigureChangeProps extends SignedChangeProps {
  /** What it changed from, for its %. */
  earlierMinor: number;
}

/**
 * The change line of a figure, as Analytics' Key figures write it: its arrow, the change, and its %
 * when that says something ("↗ CHF +500 · +25.0%"). What it is compared with follows it.
 */
export function FigureChange({ earlierMinor, ...change }: FigureChangeProps) {
  const { minor, fmt } = change;
  if (minor === 0) return <SignedChange {...change} />;
  const { arrow, sign, tone } = directionOf(minor);
  const percent = percentOf(minor, earlierMinor);
  return (
    <span className={tone}>
      <span aria-hidden className="mr-0.5">
        {arrow}
      </span>
      <SignedChange {...change} />
      {percent !== null && ` · ${sign}${fmt.percent(Math.abs(percent))}`}
    </span>
  );
}
