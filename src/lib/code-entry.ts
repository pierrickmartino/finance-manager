/**
 * The sign-in page's authenticator code, typed one digit per box. The code is held as a string
 * with one character per box, a space for an empty box, trailing empty boxes dropped.
 */

export const CODE_LENGTH = 6;

export interface CodeEntry {
  /** The code after the edit. */
  code: string;
  /** The box to focus next. */
  focus: number;
}

/**
 * What `typed` (one box's new input: a digit, nothing, or a pasted code) does to `code` at box
 * `index`. A pasted code fills from that box on, or from the first box when it is a whole code.
 */
export function enterDigits(code: string, index: number, typed: string): CodeEntry {
  const digits = typed.replace(/\D/g, '');
  if (typed !== '' && digits === '') return { code, focus: index };

  const boxes = Array.from({ length: CODE_LENGTH }, (_, i) => code[i] ?? ' ');
  const start = digits.length >= CODE_LENGTH ? 0 : index;
  const filled =
    digits === ''
      ? boxes.map((box, i) => (i === index ? ' ' : box))
      : boxes.map((box, i) => digits[i - start] ?? box);
  const next = filled.join('').trimEnd();
  const focus = digits === '' ? index : Math.min(start + digits.length, CODE_LENGTH - 1);
  return { code: next, focus };
}

/** Whether every box holds a digit. */
export function isCodeComplete(code: string): boolean {
  return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code);
}

/**
 * What was typed into a box that held `previous`, from the box's new `value`: a digit typed
 * beside the one already there is the new digit alone; a longer value (an autofilled code) is
 * taken whole.
 */
export function typedIntoBox(previous: string, value: string): string {
  if (previous === '' || value.length !== 2) return value;
  return value.startsWith(previous) ? value.slice(1) : value.slice(0, 1);
}
