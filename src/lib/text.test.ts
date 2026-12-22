import { describe, expect, it } from 'vitest';
import { listed } from './text';

describe('listed', () => {
  it.each([
    [['currency moves'], 'currency moves'],
    [['currency moves', 'Life policy values'], 'currency moves and Life policy values'],
    [
      ['currency moves', 'Real Estate Valuations', 'Life policy values'],
      'currency moves, Real Estate Valuations and Life policy values',
    ],
  ])('joins %j into one phrase', (items, phrase) => {
    expect(listed(items)).toBe(phrase);
  });
});
