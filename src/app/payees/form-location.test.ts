import { describe, expect, test } from 'vitest';
import { payeesHrefAfterForm } from './form-location';

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe('payeesHrefAfterForm', () => {
  test('opens the Payee, keeping the filter the form was sent from', () => {
    expect(payeesHrefAfterForm(form({ q: 'swiss' }), 'p1')).toBe('/payees?payee=p1&q=swiss');
  });

  test('opens the Payee alone from an unfiltered map', () => {
    expect(payeesHrefAfterForm(form({ q: '' }), 'p1')).toBe('/payees?payee=p1');
  });

  test('opens no Payee, keeping the map as it stands, after one is deleted', () => {
    expect(payeesHrefAfterForm(form({ q: 'swiss', period: 'all-time' }), undefined)).toBe(
      '/payees?q=swiss&period=all-time',
    );
  });

  test('opens the Payee alone from a form that carries no location', () => {
    expect(payeesHrefAfterForm(form({ name: 'Swisscom' }), 'p1')).toBe('/payees?payee=p1');
  });

  test('opens the Payee over the Period the form was sent from', () => {
    expect(payeesHrefAfterForm(form({ q: 'swiss', period: 'all-time' }), 'p1')).toBe(
      '/payees?payee=p1&q=swiss&period=all-time',
    );
  });

  test('ignores a Period it does not know, opening over Last 12 months', () => {
    expect(payeesHrefAfterForm(form({ period: 'fortnight' }), 'p1')).toBe('/payees?payee=p1');
  });

  test('ignores the order an old form may carry', () => {
    expect(payeesHrefAfterForm(form({ q: 'a b', sort: 'spend' }), 'p1')).toBe(
      '/payees?payee=p1&q=a+b',
    );
  });
});
