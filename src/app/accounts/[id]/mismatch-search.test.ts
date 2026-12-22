import { describe, expect, test } from 'vitest';
import { lastMatchBeforeMismatch } from './mismatch-search';

const check = (date: string, isMismatch: boolean, computedMinor: number | null = 100) => ({
  date,
  isMismatch,
  computedMinor,
});

describe('lastMatchBeforeMismatch', () => {
  test('finds the latest match before the first mismatch, in any order', () => {
    const checks = [
      check('2026-09-30', true),
      check('2026-07-31', false),
      check('2026-08-31', false),
    ];
    expect(lastMatchBeforeMismatch(checks)).toBe('2026-08-31');
  });

  test('leaves out a match after the first mismatch', () => {
    const checks = [check('2026-08-31', true), check('2026-09-30', false)];
    expect(lastMatchBeforeMismatch(checks)).toBeNull();
  });

  test('does not count a snapshot checked against nothing as a match', () => {
    const checks = [check('2026-07-31', false, null), check('2026-08-31', true)];
    expect(lastMatchBeforeMismatch(checks)).toBeNull();
  });

  test('is null when nothing disagrees', () => {
    expect(lastMatchBeforeMismatch([check('2026-08-31', false)])).toBeNull();
  });
});
