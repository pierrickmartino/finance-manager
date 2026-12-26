import { describe, expect, it } from 'vitest';
import { addHref } from './add-param';
import { closeEditHref, editHref, readEditKind } from './edit-param';

describe('the Edit drawer in the URL', () => {
  it('opens over the item the page has open, and closes back to it', () => {
    const open = editHref('/rules', 'q=migros&rule=r1', 'rule');
    expect(open).toBe('/rules?q=migros&rule=r1&edit=rule');
    expect(closeEditHref('/rules', open.split('?')[1]!)).toBe('/rules?q=migros&rule=r1');
  });

  it('reads the kind, and none for one it does not know', () => {
    expect(readEditKind('?rule=r1&edit=rule')).toBe('rule');
    expect(readEditKind('edit=spaceship')).toBeNull();
    expect(readEditKind('')).toBeNull();
  });

  it('never opens beside an Add drawer', () => {
    expect(editHref('/rules', 'add=rule&rule=r1', 'rule')).toBe('/rules?rule=r1&edit=rule');
    expect(addHref('/rules', 'rule=r1&edit=rule', 'rule')).toBe('/rules?rule=r1&add=rule');
  });

  it('sets or drops parameters as it closes', () => {
    expect(closeEditHref('/tags', 'tag=t1&edit=rule', { tag: null })).toBe('/tags');
  });
});
