import type { Formatter } from '@/lib/format';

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
