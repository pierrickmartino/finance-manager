import { describe, expect, it } from 'vitest';
import { CODE_LENGTH, enterDigits, isCodeComplete, typedIntoBox } from './code-entry';

describe('enterDigits', () => {
  it('types one digit into its box and moves focus to the next', () => {
    expect(enterDigits('12', 2, '3')).toEqual({ code: '123', focus: 3 });
  });

  it('replaces the digit already in a box', () => {
    expect(enterDigits('123456', 1, '9')).toEqual({ code: '193456', focus: 2 });
  });

  it('keeps focus on the last box once it is filled', () => {
    expect(enterDigits('12345', 5, '6')).toEqual({ code: '123456', focus: 5 });
  });

  it('ignores anything that is not a digit', () => {
    expect(enterDigits('12', 2, 'a')).toEqual({ code: '12', focus: 2 });
  });

  it('clears a box when its digit is deleted, keeping focus there', () => {
    expect(enterDigits('123', 2, '')).toEqual({ code: '12', focus: 2 });
  });

  it('fills every box from a pasted code, spaces and all', () => {
    expect(enterDigits('', 0, '123 456')).toEqual({ code: '123456', focus: 5 });
  });

  it('fills from the box pasted into', () => {
    expect(enterDigits('1', 1, '23')).toEqual({ code: '123', focus: 3 });
  });

  it('drops pasted digits that do not fit', () => {
    expect(enterDigits('123', 3, '98765')).toEqual({ code: '123987', focus: 5 });
  });

  it('fills every box from a whole pasted code, whichever box it was pasted into', () => {
    expect(enterDigits('12', 4, '654321')).toEqual({ code: '654321', focus: 5 });
  });

  it('leaves a gap where a middle digit is cleared', () => {
    expect(enterDigits('123456', 1, '')).toEqual({ code: '1 3456', focus: 1 });
  });
});

describe('isCodeComplete', () => {
  it(`is complete with ${CODE_LENGTH} digits only`, () => {
    expect(isCodeComplete('12345')).toBe(false);
    expect(isCodeComplete('1 3456')).toBe(false);
    expect(isCodeComplete('123456')).toBe(true);
  });
});

describe('typedIntoBox', () => {
  it('is the new digit when typed after the one already there', () => {
    expect(typedIntoBox('1', '19')).toBe('9');
  });

  it('is the new digit when typed before the one already there', () => {
    expect(typedIntoBox('1', '91')).toBe('9');
  });

  it('is the same digit typed again', () => {
    expect(typedIntoBox('1', '11')).toBe('1');
  });

  it('is the whole value when a code replaces the box, its first digit included', () => {
    expect(typedIntoBox('1', '123 456')).toBe('123 456');
  });

  it('is empty when the digit is deleted', () => {
    expect(typedIntoBox('1', '')).toBe('');
  });

  it('is the value as it is in an empty box', () => {
    expect(typedIntoBox('', '7')).toBe('7');
  });
});
