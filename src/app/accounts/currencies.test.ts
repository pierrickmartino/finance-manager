import { describe, expect, test } from 'vitest';
import { currencyChoices } from './currencies';

describe('currencyChoices', () => {
  test('offers CHF, EUR, GBP, AED, DKK, TRY and USD to a new Account', () => {
    expect(currencyChoices()).toEqual(['CHF', 'EUR', 'GBP', 'AED', 'DKK', 'TRY', 'USD']);
  });

  test('keeps an existing Account in an offered Currency on the same list', () => {
    expect(currencyChoices('GBP')).toEqual(['CHF', 'EUR', 'GBP', 'AED', 'DKK', 'TRY', 'USD']);
  });

  test('adds an existing Account’s own Currency when it is not offered', () => {
    expect(currencyChoices('SEK')).toEqual([
      'CHF',
      'EUR',
      'GBP',
      'AED',
      'DKK',
      'TRY',
      'USD',
      'SEK',
    ]);
  });
});
