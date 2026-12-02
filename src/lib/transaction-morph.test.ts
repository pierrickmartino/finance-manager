import { describe, expect, test } from 'vitest';
import { isMorphing } from './transaction-morph';

describe('isMorphing', () => {
  test('the Transaction detail header and the Transaction drawer header always morph', () => {
    expect(isMorphing('detail')).toBe(true);
    expect(isMorphing('drawer')).toBe(true);
  });

  test('opened from the Transaction drawer, the loading skeleton morphs', () => {
    expect(isMorphing('loading')).toBe(true);
  });

  test('stepping from another Transaction detail, the loading skeleton does not morph', () => {
    // Named, its swap for the page's header would pair the two and morph (spec #152, story 33).
    expect(isMorphing('loading', true)).toBe(false);
  });

  test('the Transaction detail header morphs even when reached from another detail', () => {
    expect(isMorphing('detail', true)).toBe(true);
  });
});
