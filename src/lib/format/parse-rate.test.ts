import { describe, expect, it } from 'vitest';
import { parseRate } from './parse-rate';

describe('parseRate', () => {
  it.each([
    ['0.9412', 'apostrophe', '0.9412'],
    ['0,9412', 'dot', '0.9412'],
    ['0,9412', 'space', '0.9412'],
    [' 1 ', 'comma', '1'],
    ['0.0061234567', 'comma', '0.0061234567'],
  ] as const)('reads "%s" (%s) as the decimal text %s', (text, format, rate) => {
    expect(parseRate(text, format)).toBe(rate);
  });

  it.each([
    ['', 'apostrophe'],
    ['abc', 'apostrophe'],
    ['-0.95', 'apostrophe'],
    ['0,95', 'apostrophe'],
    ['0.95', 'dot'],
    ['.95', 'apostrophe'],
    ['0.', 'apostrophe'],
  ] as const)('rejects "%s" (%s)', (text, format) => {
    expect(parseRate(text, format)).toBeNull();
  });
});
