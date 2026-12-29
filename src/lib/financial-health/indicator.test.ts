import { describe, expect, it } from 'vitest';
import { type DataConfidence, doubtsOfChange, type IndicatorChange } from './indicator';

const COMPLETE: DataConfidence = { level: 'complete', reasons: [] };
const partial = (...texts: string[]): DataConfidence => ({
  level: 'partial',
  reasons: texts.map((text) => ({ text })),
});

const change = (confidence: DataConfidence): IndicatorChange => ({
  unit: 'chf',
  amount: 1,
  percent: null,
  direction: 'up',
  isGood: true,
  label: 'vs 2024',
  href: null,
  confidence,
});

describe('doubtsOfChange', () => {
  it('gives what casts doubt on the change alone', () => {
    const doubts = doubtsOfChange({
      confidence: partial('A is Stale.'),
      change: change(partial('A is Stale.', 'B has a Gap.')),
    });

    expect(doubts).toEqual(partial('B has a Gap.'));
  });

  it('is none when the value has the same doubts, or the change has none, or there is none', () => {
    const stale = partial('A is Stale.');
    expect(doubtsOfChange({ confidence: stale, change: change(stale) })).toBeNull();
    expect(doubtsOfChange({ confidence: COMPLETE, change: change(COMPLETE) })).toBeNull();
    expect(doubtsOfChange({ confidence: stale, change: null })).toBeNull();
  });
});
