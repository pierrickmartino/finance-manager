import { describe, expect, it } from 'vitest';
import {
  isApplyAndNextKey,
  isPlainKeyPress,
  listStepFor,
  type ListStepKeyEvent,
} from './list-step-keys';

const press = (key: string, overrides: Partial<ListStepKeyEvent> = {}): ListStepKeyEvent => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  target: { tagName: 'BODY', isContentEditable: false },
  ...overrides,
});

describe('listStepFor', () => {
  it('steps to the next Transaction on j and the previous one on k', () => {
    expect(listStepFor(press('j'))).toBe('next');
    expect(listStepFor(press('k'))).toBe('previous');
  });

  it('ignores every other key, and capital J / K', () => {
    expect(listStepFor(press('l'))).toBeNull();
    expect(listStepFor(press('ArrowDown'))).toBeNull();
    expect(listStepFor(press('J', { shiftKey: true }))).toBeNull();
  });

  it('does nothing with Ctrl, Cmd, Alt or Shift held', () => {
    expect(listStepFor(press('j', { ctrlKey: true }))).toBeNull();
    expect(listStepFor(press('k', { metaKey: true }))).toBeNull();
    expect(listStepFor(press('j', { altKey: true }))).toBeNull();
    expect(listStepFor(press('k', { shiftKey: true }))).toBeNull();
  });

  it('does nothing while typing in an input, textarea, select or editable element', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
      expect(listStepFor(press('j', { target: { tagName, isContentEditable: false } }))).toBeNull();
    }
    expect(
      listStepFor(press('k', { target: { tagName: 'DIV', isContentEditable: true } })),
    ).toBeNull();
  });

  it('still steps while focus is on a link or button', () => {
    expect(listStepFor(press('j', { target: { tagName: 'A', isContentEditable: false } }))).toBe(
      'next',
    );
    expect(
      listStepFor(press('k', { target: { tagName: 'BUTTON', isContentEditable: false } })),
    ).toBe('previous');
  });

  it('does nothing for a key already handled, such as during IME composition', () => {
    expect(listStepFor(press('j', { isComposing: true }))).toBeNull();
  });
});

describe('isPlainKeyPress', () => {
  it('is a shortcut on a ticked checkbox or radio, never in a text input', () => {
    const on = (type: string) => press('c', { target: { tagName: 'INPUT', type } });
    expect(isPlainKeyPress(on('checkbox'))).toBe(true);
    expect(isPlainKeyPress(on('radio'))).toBe(true);
    expect(isPlainKeyPress(on('text'))).toBe(false);
    expect(isPlainKeyPress(press('c', { target: { tagName: 'INPUT' } }))).toBe(false);
  });

  it('is no shortcut with a modifier held', () => {
    expect(isPlainKeyPress(press('c'))).toBe(true);
    expect(isPlainKeyPress(press('c', { metaKey: true }))).toBe(false);
  });
});

describe('isApplyAndNextKey', () => {
  it('is Cmd+Enter or Ctrl+Enter, even from inside a select', () => {
    const select = { target: { tagName: 'SELECT' } };
    expect(isApplyAndNextKey(press('Enter', { metaKey: true, ...select }))).toBe(true);
    expect(isApplyAndNextKey(press('Enter', { ctrlKey: true, ...select }))).toBe(true);
  });

  it('is not plain Enter, nor with Shift or Alt also held, nor while composing', () => {
    expect(isApplyAndNextKey(press('Enter'))).toBe(false);
    expect(isApplyAndNextKey(press('Enter', { metaKey: true, shiftKey: true }))).toBe(false);
    expect(isApplyAndNextKey(press('Enter', { ctrlKey: true, altKey: true }))).toBe(false);
    expect(isApplyAndNextKey(press('Enter', { metaKey: true, isComposing: true }))).toBe(false);
  });
});
