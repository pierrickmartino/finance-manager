import { describe, expect, it } from 'vitest';
import { confirmationFor } from './action-form-confirm';

function formWith(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
}

describe('confirmationFor', () => {
  it('asks nothing when the form names no confirmation', () => {
    expect(confirmationFor({}, formWith({ name: 'Rent' }))).toBeNull();
  });

  it('asks the fixed message whatever the form holds', () => {
    expect(confirmationFor({ confirmMessage: 'Delete "Rent"?' }, formWith({}))).toBe(
      'Delete "Rent"?',
    );
  });

  it('asks the message of the value chosen in the named field', () => {
    const confirmByValue = { field: 'groupId', messages: { g2: 'Move to Income?' } };
    expect(confirmationFor({ confirmByValue }, formWith({ groupId: 'g2' }))).toBe(
      'Move to Income?',
    );
  });

  it('asks nothing for a value with no message of its own', () => {
    const confirmByValue = { field: 'groupId', messages: { g2: 'Move to Income?' } };
    expect(confirmationFor({ confirmByValue }, formWith({ groupId: 'g3' }))).toBeNull();
  });

  it('prefers the chosen value’s message to the fixed one', () => {
    const options = {
      confirmMessage: 'Merge?',
      confirmByValue: { field: 'targetId', messages: { c2: 'Merge into Food › Groceries?' } },
    };
    expect(confirmationFor(options, formWith({ targetId: 'c2' }))).toBe(
      'Merge into Food › Groceries?',
    );
    expect(confirmationFor(options, formWith({ targetId: 'c9' }))).toBe('Merge?');
  });
});
