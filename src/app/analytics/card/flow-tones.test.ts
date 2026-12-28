import { describe, expect, it } from 'vitest';
import { RING_TONES } from '@/lib/reporting/ring';
import { flowTone, ringTone } from './flow-tones';

const SLOTS = Array.from({ length: RING_TONES }, (_, slot) => slot);

describe('flowTone', () => {
  it('draws money out in shades of negative and money in in the ramp', () => {
    for (const slot of SLOTS) {
      expect(flowTone('out', slot)).toContain('var(--color-negative)');
      expect(flowTone('in', slot)).toBe(`var(--color-ramp-${slot + 1})`);
    }
  });

  it('gives each named part a tone of its own', () => {
    expect(new Set(SLOTS.map((slot) => flowTone('out', slot))).size).toBe(RING_TONES);
  });

  it('draws every ring in the ramp, "Other" in rule-strong', () => {
    for (const slot of SLOTS) expect(ringTone(slot)).toBe(`var(--color-ramp-${slot + 1})`);
    expect(ringTone(null)).toBe('var(--color-rule-strong)');
  });

  it('draws "Other" in rule-strong both ways', () => {
    expect(flowTone('out', null)).toBe('var(--color-rule-strong)');
    expect(flowTone('in', null)).toBe('var(--color-rule-strong)');
  });
});
