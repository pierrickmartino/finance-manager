import { describe, expect, test } from 'vitest';
import type { ListStepKeyEvent } from '@/lib/list-step-keys';
import { rowKeyAction } from './row-keys';

const press = (key: string, extra: Partial<ListStepKeyEvent> = {}): ListStepKeyEvent => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  target: { tagName: 'A' },
  ...extra,
});

describe('rowKeyAction', () => {
  test.each([
    ['j', 'next'],
    ['ArrowDown', 'next'],
    ['k', 'previous'],
    ['ArrowUp', 'previous'],
    ['Home', 'first'],
    ['End', 'last'],
    ['x', 'tick'],
  ] as const)('%s → %s', (key, action) => {
    expect(rowKeyAction(press(key))).toBe(action);
  });

  test('Shift+x ticks a range, from the last ticked row', () => {
    expect(rowKeyAction(press('X', { shiftKey: true }))).toBe('tickRange');
  });

  test('works from a row checkbox too', () => {
    expect(rowKeyAction(press('j', { target: { tagName: 'INPUT', type: 'checkbox' } }))).toBe(
      'next',
    );
  });

  test('leaves other keys and modified ones to the browser', () => {
    expect(rowKeyAction(press('Enter'))).toBeNull();
    expect(rowKeyAction(press('j', { metaKey: true }))).toBeNull();
    expect(rowKeyAction(press('ArrowDown', { altKey: true }))).toBeNull();
    expect(rowKeyAction(press('x', { isComposing: true }))).toBeNull();
  });
});
