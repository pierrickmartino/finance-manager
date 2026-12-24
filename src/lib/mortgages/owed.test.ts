import { expect, test } from 'vitest';
import { owedOf } from './owed';

test('reads a loan balance as what is owed: positive, and never a negative zero', () => {
  expect(owedOf(-62_000_000)).toBe(62_000_000);
  expect(owedOf(1_000)).toBe(-1_000);
  expect(Object.is(owedOf(0), 0)).toBe(true);
});
