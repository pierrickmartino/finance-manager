import { ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import type { Formatter } from '@/lib/format';
import { directionOf } from '@/lib/reporting/change-direction';
import type { KeyFigureChange } from '@/server/services/analytics';
import { BASE_CURRENCY } from '@/lib/currency';

/** Good in `positive`, bad in `negative`: more spending never shows in green. */
export function toneOf(isGood: boolean | null): string {
  if (isGood === null) return 'text-muted';
  return isGood ? 'text-positive' : 'text-negative';
}

/** A change in words: its arrow, its signed amount and %, and the whole line as it is spoken. */
interface ChangeWords {
  arrow: string;
  amount: string;
  percent: string | null;
  /** Both figures and the dates it is compared with, for assistive technology and the tooltip. */
  spoken: string;
}

function wordsOf(change: KeyFigureChange, fmt: Formatter): ChangeWords {
  const { arrow, sign, word } = directionOf(change.amount);
  // The code, then the number with its sign, as every signed amount is written (ADR-0044).
  const number = fmt.amount(Math.abs(change.amount), { isWhole: true });
  const amount = `${BASE_CURRENCY} ${sign}${number}`;
  const percent =
    change.percent === null ? null : `${sign}${fmt.percent(Math.abs(change.percent))}`;
  const allFigures = [amount, percent].filter(Boolean).join(' · ');
  const spoken = `${word[0]!.toUpperCase()}${word.slice(1)} ${allFigures} ${change.label}`;
  return { arrow, amount, percent, spoken };
}

const CHANGE_LINK_CLASS = `touch-target inline-flex flex-wrap items-baseline gap-x-1 text-sm tabular-nums ${ROW_LINK_CLASS}`;

interface ChangeLinkProps {
  change: KeyFigureChange;
  words: ChangeWords;
  /** What it shows after its arrow, in the change's tone. */
  figures: string;
  /** The dates it is compared with, when nothing nearby already names them. */
  isLabelShown: boolean;
}

/** A change opening the Transactions of both stretches (for Net worth, the Accounts then). */
function ChangeLink({ change, words, figures, isLabelShown }: ChangeLinkProps) {
  return (
    <Link
      href={change.href}
      aria-label={words.spoken}
      title={words.spoken}
      className={CHANGE_LINK_CLASS}
    >
      <span className={toneOf(change.isGood)}>
        <span aria-hidden className="mr-0.5">
          {words.arrow}
        </span>
        {figures}
      </span>
      {isLabelShown && <span className="text-muted">{change.label}</span>}
    </Link>
  );
}

interface ChangeLineProps {
  change: KeyFigureChange;
  fmt: Formatter;
  /** Leave out the dates it is compared with, when a header nearby already names them. */
  isLabelHidden?: boolean;
}

/**
 * A figure's change line under its amount: the arrow, the absolute change, the % when there is
 * one, and the dates it is compared with ("↗ CHF +500 · +25.0% vs 1–22 Oct").
 */
export function ChangeLine({ change, fmt, isLabelHidden = false }: ChangeLineProps) {
  const words = wordsOf(change, fmt);
  const figures = [words.amount, words.percent].filter(Boolean).join(' · ');
  return (
    <ChangeLink change={change} words={words} figures={figures} isLabelShown={!isLabelHidden} />
  );
}

interface ChangePercentProps {
  change: KeyFigureChange;
  fmt: Formatter;
}

/**
 * A change as its % alone (its amount when there is no %), for a table whose column already
 * shows the earlier amount and names the dates; its accessible name still says the whole line.
 */
export function ChangePercent({ change, fmt }: ChangePercentProps) {
  const words = wordsOf(change, fmt);
  return (
    <ChangeLink
      change={change}
      words={words}
      figures={words.percent ?? words.amount}
      isLabelShown={false}
    />
  );
}
