import { describe, expect, it } from 'vitest';
import { addHref } from './add-param';
import { closeEditHref, editHref, isEditOpen } from './edit-param';

const RULE = { kind: 'rule' } as const;
const HOLDER = { kind: 'holder', itemId: 'h1' } as const;
const queryOf = (href: string) => href.split('?')[1] ?? '';

describe('the Edit drawer in the URL', () => {
  it('opens over the item the page has open, and closes back to it', () => {
    const open = editHref('/rules', 'q=migros&rule=r1', RULE);
    expect(open).toBe('/rules?q=migros&rule=r1&edit=rule');
    expect(isEditOpen(queryOf(open), RULE)).toBe(true);
    expect(closeEditHref('/rules', queryOf(open))).toBe('/rules?q=migros&rule=r1');
  });

  it('names the item where the page shows several, opening that one alone', () => {
    const open = editHref('/accounts/pension', '', HOLDER);
    expect(open).toBe('/accounts/pension?edit=holder&item=h1');
    expect(isEditOpen(queryOf(open), HOLDER)).toBe(true);
    expect(isEditOpen(queryOf(open), { ...HOLDER, itemId: 'h2' })).toBe(false);
    expect(isEditOpen(queryOf(open), { kind: 'holder' })).toBe(false);
    expect(closeEditHref('/accounts/pension', queryOf(open))).toBe('/accounts/pension');
  });

  it('opens nothing without the parameter, or for another kind', () => {
    expect(isEditOpen('', RULE)).toBe(false);
    expect(isEditOpen('edit=holder', RULE)).toBe(false);
  });

  it('never opens beside another drawer', () => {
    expect(editHref('/rules', 'add=rule&rule=r1', RULE)).toBe('/rules?rule=r1&edit=rule');
    expect(addHref('/accounts/pension', 'edit=holder&item=h1', 'holder')).toBe(
      '/accounts/pension?add=holder',
    );
    expect(editHref('/p', 'edit=holder&item=h1', { kind: 'life-policy' })).toBe(
      '/p?edit=life-policy',
    );
  });

  it('sets or drops parameters as it closes', () => {
    expect(closeEditHref('/tags', 'tag=t1&edit=rule', { tag: null })).toBe('/tags');
  });
});
