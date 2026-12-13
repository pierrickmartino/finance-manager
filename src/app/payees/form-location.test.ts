import { describe, expect, test } from 'vitest';
import { payeesHrefAfterForm } from './form-location';

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe('payeesHrefAfterForm', () => {
  test('opens the Payee, keeping the filter and order the form was sent from', () => {
    expect(payeesHrefAfterForm(form({ q: 'swiss', sort: 'spend' }), 'p1')).toBe(
      '/payees?payee=p1&q=swiss&sort=spend',
    );
  });

  test('opens the Payee alone from an unfiltered A-Z list', () => {
    expect(payeesHrefAfterForm(form({ q: '', sort: 'name' }), 'p1')).toBe('/payees?payee=p1');
  });

  test('opens no Payee, keeping the list, after one is deleted', () => {
    expect(payeesHrefAfterForm(form({ q: 'swiss', period: 'all-time' }), undefined)).toBe(
      '/payees?q=swiss&period=all-time',
    );
  });

  test('opens the Payee alone from a form that carries no location', () => {
    expect(payeesHrefAfterForm(form({ name: 'Swisscom' }), 'p1')).toBe('/payees?payee=p1');
  });

  test('opens the Payee over the Period the form was sent from', () => {
    expect(payeesHrefAfterForm(form({ q: 'swiss', sort: 'spend', period: 'all-time' }), 'p1')).toBe(
      '/payees?payee=p1&q=swiss&sort=spend&period=all-time',
    );
  });

  test('ignores a Period it does not know, opening over Last 12 months', () => {
    expect(payeesHrefAfterForm(form({ period: 'fortnight' }), 'p1')).toBe('/payees?payee=p1');
  });

  test('ignores an order it does not know', () => {
    expect(payeesHrefAfterForm(form({ q: 'a b', sort: 'bogus' }), 'p1')).toBe(
      '/payees?payee=p1&q=a+b',
    );
  });
});
