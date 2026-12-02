import { describe, expect, it } from 'vitest';
import { logoUrl, monogram, normalizeWebsite } from './website';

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

describe('logoUrl', () => {
  it("is the website's favicon, and none without a website", () => {
    expect(logoUrl('ubs.com')).toBe('https://www.google.com/s2/favicons?domain=ubs.com&sz=64');
    expect(logoUrl(null)).toBeNull();
  });
});

describe('monogram', () => {
  it.each([
    ['Crédit Agricole', 'CA'],
    ['UBS', 'UB'],
    ['  bank   cler ', 'BC'],
    ['Ö', 'Ö'],
  ])('reads %j as %j', (name, letters) => {
    expect(monogram(name)).toBe(letters);
  });
});
