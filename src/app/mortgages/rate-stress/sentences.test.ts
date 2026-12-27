import { describe, expect, it } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { exposureSentences, withheldSentence } from './sentences';

const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

describe('exposureSentences', () => {
  it('says what is SARON, what matures next and what is in no Tranche', () => {
    expect(
      exposureSentences(
        {
          owedMinor: 2_000_000_00,
          saronMinor: 600_000_00,
          notInTrancheMinor: 50_000_00,
          nextFixed: { owedMinor: 500_000_00, maturityDate: '2028-03-31' },
        },
        fmt,
      ),
    ).toEqual([
      "CHF 600'000 (30.0%) is SARON and follows the market now.",
      `The next fixed Tranche, CHF 500'000, matures on ${fmt.date('2028-03-31')}.`,
      "CHF 50'000 is not in any Tranche, so its rate type is not known.",
    ]);
  });

  it('leaves out what there is none of', () => {
    const basis = { owedMinor: 100, saronMinor: 0, notInTrancheMinor: 0, nextFixed: null };

    expect(exposureSentences(basis, fmt)).toEqual([]);
  });
});

describe('withheldSentence', () => {
  it('gives the reason, naming the Mortgages with no interest', () => {
    expect(withheldSentence({ kind: 'debtGrew' })).toBe(
      'Not compared with the last 12 months: today’s debt is over a tenth above its average over the last 12 months.',
    );
    expect(withheldSentence({ kind: 'noInterest', mortgages: ['Chalet', 'Flat'] })).toBe(
      'Not compared with the last 12 months: no Mortgage interest was booked in the last 12 months for Chalet, Flat.',
    );
  });
});
