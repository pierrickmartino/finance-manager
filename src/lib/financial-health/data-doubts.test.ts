import { describe, expect, it } from 'vitest';
import { countSubjects, dataDoubts, doubtsInWords, ownReasons, reasonsBeyond } from './data-doubts';
import type {
  ConfidenceReason,
  DataConfidence,
  FinancialHealth,
  FinancialIndicator,
  IndicatorChange,
  ReasonSubject,
} from './indicator';
import type { FinancialInsight } from './insight';

const COMPLETE: DataConfidence = { level: 'complete', reasons: [] };
const NO_INCOME: ConfidenceReason = { text: 'Income is zero over this Period.' };
const UNCLASSIFIED: ConfidenceReason = {
  text: 'Unclassified money is not above 1% of Income plus Expense',
  value: { unit: 'chf', amount: 100 },
};

const partial = (...reasons: ConfidenceReason[]): DataConfidence => ({ level: 'partial', reasons });

/** A reason about one holding, whose fix is at `/<id>` unless said. */
const about = (
  name: string,
  problem: string,
  {
    kind = 'Account',
    id = name,
    text = `${name} ${problem}.`,
    href = `/${id}`,
  }: { kind?: string; id?: string; text?: string; href?: string } = {},
): ConfidenceReason => ({
  text,
  about: { kind: kind as ReasonSubject['kind'], id, name, problem },
  link: { label: 'Fix it', href },
});

const STALE = about('Joint', 'is Stale');
const NEW = about('Spare', 'has no Import yet');

const indicator = (
  confidence: DataConfidence,
  ofChange: DataConfidence | null = null,
): FinancialIndicator => {
  const change: IndicatorChange | null = ofChange && {
    unit: 'chf',
    amount: 1,
    percent: null,
    direction: 'up',
    isGood: true,
    label: 'vs 2024',
    href: null,
    confidence: ofChange,
  };
  return {
    id: 'profit',
    dimension: 'profitability',
    label: 'Profit',
    description: '',
    value: { unit: 'chf', amount: 1 },
    reference: { kind: 'date', date: '2025-01-01' },
    earlier: null,
    change,
    comparisonNote: null,
    assessment: 'neutral',
    confidence,
    calculation: { formula: '', inputs: [], limits: [] },
    href: null,
    links: [],
  };
};

const insightWith = (confidence: DataConfidence): FinancialInsight => ({
  rule: 'FH-001',
  dimension: 'spendingStructure',
  title: 'Title',
  message: [],
  assessment: 'neutral',
  confidence,
  indicatorIds: [],
  condition: [],
  assumptions: [],
  links: [],
  chfAtStake: 0,
  causes: [],
});

const doubtsOf = (...indicators: FinancialIndicator[]) => {
  const dimensions: FinancialHealth['dimensions'] = [
    { id: 'liquidity', label: 'Liquidity', indicators },
  ];
  return dataDoubts({ dimensions, insights: [] });
};

describe('ownReasons', () => {
  it("keeps a figure's own reasons and its note, without those about the data", () => {
    const confidence = { ...partial(STALE, NO_INCOME), note: UNCLASSIFIED };

    expect(ownReasons(confidence)).toEqual([NO_INCOME, UNCLASSIFIED]);
  });
});

describe('countSubjects', () => {
  it('counts each kind once per holding, however many its reasons', () => {
    const subjects = [
      { kind: 'Mortgage', id: '1' },
      { kind: 'Account', id: '1' },
      { kind: 'Account', id: '1' },
      { kind: 'Account', id: '2' },
      { kind: 'Life policy', id: '1' },
      { kind: 'Life policy', id: '2' },
      { kind: 'FX rates', id: 'stale' },
      { kind: 'FX rates', id: 'transactions' },
    ] as const;

    expect(countSubjects(subjects)).toBe(
      '2 Accounts, 1 Mortgage, 2 Life policies and the FX rates',
    );
  });

  it('opens a sentence when the FX rates stand alone', () => {
    expect(countSubjects([{ kind: 'FX rates', id: 'stale' }])).toBe('The FX rates');
  });
});

describe('dataDoubts', () => {
  it('tells a holding once with all that is wrong with it, that on the most figures first', () => {
    const mismatch = about('Joint', 'does not match', { href: '/ledger' });

    const doubts = doubtsOf(
      indicator(partial(NEW, STALE)),
      indicator(partial(STALE, mismatch)),
      indicator(COMPLETE),
    );

    expect(doubts).toEqual([
      {
        key: 'Account Joint',
        subject: { kind: 'Account', id: 'Joint', name: 'Joint' },
        problems: ['is Stale', 'does not match'],
        links: [
          { label: 'Fix it', href: '/Joint' },
          { label: 'Fix it', href: '/ledger' },
        ],
        affected: 2,
      },
      expect.objectContaining({ key: 'Account Spare', affected: 1 }),
    ]);
  });

  it('counts an indicator once when its value and its change are both in doubt', () => {
    const [doubt] = doubtsOf(indicator(partial(STALE), partial(STALE)));
    expect(doubt?.affected).toBe(1);
  });

  it('counts a doubt over the change alone', () => {
    expect(doubtsOf(indicator(COMPLETE, partial(STALE)))).toHaveLength(1);
  });

  it('says a Gap once, whatever the dates each figure reads', () => {
    const [doubt] = doubtsOf(
      indicator(partial(about('Joint', 'has Gaps', { text: 'Joint has a Gap: 1 Mar.' }))),
      indicator(partial(about('Joint', 'has Gaps', { text: 'Joint has 2 Gaps.' }))),
    );
    expect(doubt?.problems).toEqual(['has Gaps']);
  });

  it('keeps two holdings of the same name apart', () => {
    const other = about('Joint', 'is Stale', { id: 'other' });
    expect(doubtsOf(indicator(partial(STALE, other)))).toHaveLength(2);
  });

  it('tells what casts doubt on an insight or its cause alone, affecting no figure', () => {
    const cause = insightWith(partial(NEW));
    const doubts = dataDoubts({
      dimensions: [],
      insights: [{ ...insightWith(partial(STALE)), causes: [cause] }],
    });
    expect(doubts.map(({ key, affected }) => [key, affected])).toEqual([
      ['Account Joint', 0],
      ['Account Spare', 0],
    ]);
  });

  it("leaves out a figure's own reasons and Unclassified money", () => {
    const own = { ...partial(NO_INCOME), note: UNCLASSIFIED };
    expect(doubtsOf(indicator(own))).toEqual([]);
  });
});

describe('doubtsInWords', () => {
  it('agrees with what it counts', () => {
    const fx = about('The FX rates', 'are Stale', { kind: 'FX rates' });
    const words = (...reasons: ConfidenceReason[]) =>
      doubtsInWords(doubtsOf(indicator(partial(...reasons))));

    expect(words(STALE)).toBe('1 Account leaves figures Partial or Unavailable.');
    expect(words(STALE, NEW)).toBe('2 Accounts leave figures Partial or Unavailable.');
    expect(words(fx)).toBe('The FX rates leave figures Partial or Unavailable.');
  });
});

describe('reasonsBeyond', () => {
  const insight = { ...partial(STALE, NO_INCOME), note: UNCLASSIFIED };

  it('leaves out what the indicator says of its value or its change', () => {
    const ofValue = indicator({ ...COMPLETE, note: UNCLASSIFIED });
    const ofChange = indicator(COMPLETE, partial(NO_INCOME));

    expect(reasonsBeyond(insight, ofValue)).toEqual({ reasons: [NO_INCOME], isCut: true });
    expect(reasonsBeyond(insight, ofChange)).toEqual({ reasons: [UNCLASSIFIED], isCut: true });
  });

  it('counts nothing as left out when they share data in doubt alone', () => {
    expect(reasonsBeyond(partial(STALE), indicator(partial(STALE)))).toEqual({
      reasons: [],
      isCut: false,
    });
  });

  it('keeps all its own on a row with no indicator', () => {
    expect(reasonsBeyond(insight, null)).toEqual({
      reasons: [NO_INCOME, UNCLASSIFIED],
      isCut: false,
    });
  });
});
