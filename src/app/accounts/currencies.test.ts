import { describe, expect, test } from 'vitest';
import { currencyChoices } from './currencies';

describe('currencyChoices', () => {
  test('offers CHF, EUR and GBP to a new Account', () => {
    expect(currencyChoices()).toEqual(['CHF', 'EUR', 'GBP']);
  });

  test('keeps an existing Account in an offered Currency on the same list', () => {
    expect(currencyChoices('GBP')).toEqual(['CHF', 'EUR', 'GBP']);
  });

  test('adds an existing Account’s own Currency when it is not offered', () => {
    expect(currencyChoices('USD')).toEqual(['CHF', 'EUR', 'GBP', 'USD']);
  });
});
