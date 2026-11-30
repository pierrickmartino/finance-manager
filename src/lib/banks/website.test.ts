import { describe, expect, it } from 'vitest';
import { bankLogoUrl, bankMonogram, normalizeWebsite } from './website';

describe('normalizeWebsite', () => {
  it.each([
    ['ubs.com', 'ubs.com'],
    ['  UBS.com ', 'ubs.com'],
    ['www.ubs.com', 'ubs.com'],
    ['https://www.ubs.com/ch/en.html?x=1', 'ubs.com'],
    ['http://credit-agricole.fr', 'credit-agricole.fr'],
    ['ebanking.bcge.ch', 'ebanking.bcge.ch'],
  ])('keeps the bare host name of %j', (typed, host) => {
    expect(normalizeWebsite(typed)).toBe(host);
  });

  it('reads a blank website as none', () => {
    expect(normalizeWebsite('   ')).toBeNull();
  });

  it.each(['ubs', 'ftp://ubs.com', 'javascript:alert(1)', 'not a site', '-ubs.com', 'a..b'])(
    'rejects %j',
    (typed) => {
      expect(normalizeWebsite(typed)).toBeUndefined();
    },
  );
});

describe('bankLogoUrl', () => {
  it("is the website's favicon, and none without a website", () => {
    expect(bankLogoUrl('ubs.com')).toBe('https://www.google.com/s2/favicons?domain=ubs.com&sz=64');
    expect(bankLogoUrl(null)).toBeNull();
  });
});

describe('bankMonogram', () => {
  it.each([
    ['Crédit Agricole', 'CA'],
    ['UBS', 'UB'],
    ['  bank   cler ', 'BC'],
    ['Ö', 'Ö'],
  ])('reads %j as %j', (name, monogram) => {
    expect(bankMonogram(name)).toBe(monogram);
  });
});
