import { describe, expect, it } from 'vitest';
import {
  citeReasons,
  NO_REFERENCES,
  referencesBlock,
  sharedReferences,
} from './confidence-references';

const STALE = 'An Account is Stale: its data ends 12 Jun 2024.';
const NEW = 'An Account has no Import yet.';
const RATE = 'An Account has no FX rate and is not counted.';

describe('sharedReferences', () => {
  it('numbers the reasons given in several places, in the order first given', () => {
    const references = sharedReferences([[NEW, STALE], [RATE], [STALE], [NEW]]);

    expect([...references]).toEqual([
      [NEW, 'DC-1'],
      [STALE, 'DC-2'],
    ]);
  });

  it('leaves out a reason given several times in one place only', () => {
    expect(sharedReferences([[STALE, STALE], [NEW]]).size).toBe(0);
  });
});

describe('citeReasons', () => {
  it('cites the shared reasons with their count, and gives the others in full', () => {
    const references = sharedReferences([
      [STALE, NEW],
      [STALE, NEW],
    ]);

    expect(citeReasons([STALE, STALE, NEW, RATE], references)).toEqual({
      cited: ['DC-1 ×2', 'DC-2'],
      inFull: [RATE],
    });
  });

  it('gives a reason alike for several holdings once, with its count, when it is not shared', () => {
    expect(citeReasons([STALE, STALE], NO_REFERENCES)).toEqual({
      cited: [],
      inFull: [`${STALE} (2 times)`],
    });
  });
});

describe('referencesBlock', () => {
  it('lists each reference with its sentence', () => {
    const [block] = referencesBlock(sharedReferences([[STALE], [STALE]]));

    expect(block).toContain('### Data confidence references\n');
    expect(block).toContain(`\n- DC-1: ${STALE}`);
  });

  it('is nothing when no reason is shared', () => {
    expect(referencesBlock(NO_REFERENCES)).toEqual([]);
  });
});
