import { describe, expect, test } from 'vitest';
import { moneyDirectionOf, signedAmount, typedDirection } from './direction';

describe('signedAmount', () => {
  test('books an unsigned amount as money out when money out is chosen', () => {
    expect(signedAmount(4520, 'out')).toBe(-4520);
  });

  test('keeps an amount typed with a minus as money out, whatever is chosen', () => {
    expect(signedAmount(-4520, 'out')).toBe(-4520);
    expect(signedAmount(-4520, 'in')).toBe(-4520);
  });

  test('keeps the amount as typed for money in, or with no direction sent', () => {
    expect(signedAmount(4520, 'in')).toBe(4520);
    expect(signedAmount(4520, null)).toBe(4520);
  });

  test('leaves zero as zero, for the service to refuse', () => {
    expect(signedAmount(0, 'out')).toBe(0);
  });
});

describe('typedDirection', () => {
  test('reads every minus the amount parser reads as money out', () => {
    expect(['-5', '\u22125', '\u20135', ' -5'].map(typedDirection)).toEqual(Array(4).fill('out'));
  });

  test('reads a plus as money in, and no sign as no change', () => {
    expect(typedDirection('+5')).toBe('in');
    expect(typedDirection('5')).toBeNull();
    expect(typedDirection('')).toBeNull();
  });
});

describe('moneyDirectionOf', () => {
  test('reads the two directions and nothing else', () => {
    expect(['out', 'in', 'both', null].map(moneyDirectionOf)).toEqual(['out', 'in', null, null]);
  });
});
