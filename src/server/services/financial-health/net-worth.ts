import { type DateWriter, periodDates } from '@/lib/analytics/period';
import type { AccountBalancesCard } from '@/lib/analytics/cards';
import type { CalculationInput, DataConfidence } from '@/lib/financial-health/indicator';
import type { KeyFigureChange } from '../analytics/key-figure-change';
import { chf, emptyWord, chfChange } from './figures';
import { unavailable } from './confidence';
import type { Indicator } from './reading';

/** Financial health's Net worth today and its growth over the Period (GLOSSARY: Net worth). */

/** Net worth on a day, and the Accounts then. */
interface NetWorthPoint {
  amount: number;
  href: string;
}

/** Net worth at both ends of the Period, as Analytics' Key figures read it. */
export interface NetWorthReading {
  /** The Period's first day. */
  from: string;
  today: string;
  /** The day before the Period, whose end Net worth opens at. */
  start: string;
  /** How the page writes its dates; in words without one. */
  writeDate?: DateWriter;
  /** The first day any Account holds data. */
  dataStart: string | null;
  opening: NetWorthPoint;
  closing: NetWorthPoint;
  /** Over the Period; null when the Account data doesn't reach back to its start. */
  change: KeyFigureChange | null;
  /** Analytics' Account balances Card, whose foot Net worth is. */
  card: AccountBalancesCard;
  confidence: DataConfidence;
}

/** Nothing held has an FX rate: Net worth is unknown, not zero. */
const isUnknown = ({ card }: NetWorthReading): boolean =>
  card.net.total === null && card.unconvertedCount > 0;

/** Net worth today, or a figure read from it, with why it has no value when it has none. */
export function knownNetWorth(netWorth: NetWorthReading): {
  isKnown: boolean;
  confidence: DataConfidence;
} {
  const { confidence } = netWorth;
  return isUnknown(netWorth)
    ? { isKnown: false, confidence: unavailable('No balance can be converted to CHF.', confidence) }
    : { isKnown: true, confidence };
}

export const dayWords = (date: string, writeDate?: DateWriter): string =>
  periodDates({ from: date, to: date }, writeDate);

/** Why a balance has no change: the Account data starts too late. */
export const dataStartNote = ({ dataStart, writeDate }: NetWorthReading): string | null =>
  dataStart === null ? null : `Not compared: Account data starts ${dayWords(dataStart, writeDate)}`;

/** The Card's subtotals Net worth adds up; a side nothing counts on is left out. */
function sideInputs({ card, closing }: NetWorthReading): CalculationInput[] {
  const sides = [
    { id: 'liquidAssets', label: 'Liquid assets', side: card.liquidAssets },
    { id: 'locked', label: 'Locked', side: card.locked },
    { id: 'realEstate', label: 'Real Estate', side: card.realEstate },
    { id: 'debt', label: 'Debt', side: card.debt },
  ] as const;
  return sides
    .filter(({ side }) => side.items.length > 0)
    .map(({ id, label, side }) => ({
      id,
      label,
      value: side.total === null ? null : chf(side.total),
      href: id === 'realEstate' ? side.totalHref : closing.href,
    }));
}

export function netWorthIndicator(netWorth: NetWorthReading): Indicator {
  const { today, opening, closing } = netWorth;
  const { isKnown, confidence } = knownNetWorth(netWorth);
  const change = isKnown ? netWorth.change : null;
  return {
    id: 'netWorth',
    label: 'Net worth',
    description: 'What the household holds less what it owes.',
    value: isKnown ? chf(closing.amount) : null,
    reference: { kind: 'date', date: today },
    earlier: change && chf(opening.amount),
    change: change && chfChange(change, confidence),
    comparisonNote: change ? null : dataStartNote(netWorth),
    assessment: 'neutral',
    confidence,
    calculation: {
      formula: 'Liquid assets + Locked + Real Estate + Debt, which counts against it',
      inputs: sideInputs(netWorth),
      limits: [
        'Pension assets never count in it.',
        'It moves with FX rates and entered values even when no money moves.',
      ],
    },
    href: closing.href,
    links: [],
  };
}

/** Net worth at both ends of the Period, as what is worked out from them lists them. */
export function bothEnds(netWorth: NetWorthReading): CalculationInput[] {
  const { start, opening, closing, writeDate } = netWorth;
  const { isKnown } = knownNetWorth(netWorth);
  return [
    {
      id: 'openingNetWorth',
      label: `Net worth at the end of ${dayWords(start, writeDate)}`,
      value: chf(opening.amount),
      href: opening.href,
    },
    {
      id: 'closingNetWorth',
      label: 'Net worth today',
      value: isKnown ? chf(closing.amount) : null,
      href: closing.href,
    },
  ];
}

/** Why there is no growth; null when there is one. */
function noGrowth(netWorth: NetWorthReading): string | null {
  const { opening, change, start, dataStart, writeDate } = netWorth;
  if (opening.amount <= 0) {
    return `Net worth was ${emptyWord(opening.amount)} on ${dayWords(start, writeDate)}.`;
  }
  if (change === null) {
    return `Account data starts ${dayWords(dataStart ?? start, writeDate)}, after the Period opens.`;
  }
  if (change.percent === null)
    return 'Net worth moved too far from where it opened for a % to say.';
  return null;
}

/** Net worth's growth over the Period: the % Analytics gives beside its change. */
export function netWorthGrowthIndicator(netWorth: NetWorthReading): Indicator {
  const { from, today, closing, change } = netWorth;
  const { isKnown, confidence } = knownNetWorth(netWorth);
  const reason = isKnown ? noGrowth(netWorth) : null;
  const hasGrowth = isKnown && reason === null;
  return {
    id: 'netWorthGrowth',
    label: 'Net worth growth',
    description: 'How much Net worth grew over the Period, as a share of where it opened.',
    value: hasGrowth ? { unit: 'percent', amount: change!.percent! } : null,
    reference: { kind: 'period', from, to: today },
    earlier: null,
    change: null,
    comparisonNote: 'Not compared: it is a change itself',
    assessment: 'neutral',
    confidence: reason === null ? confidence : unavailable(reason, confidence),
    calculation: {
      formula: 'Change in Net worth ÷ Net worth at the start of the Period',
      inputs: bothEnds(netWorth),
      limits: ['There is no growth when Net worth opens at zero or below.'],
    },
    href: closing.href,
    links: [],
  };
}
