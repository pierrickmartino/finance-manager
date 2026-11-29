'use client';

import { useRef } from 'react';
import { INPUT_CLASS } from '@/components/form';
import { CODE_LENGTH, enterDigits, typedIntoBox } from '@/lib/code-entry';

interface CodeBoxesProps {
  /** One character per box, a space for an empty one (src/lib/code-entry.ts). */
  value: string;
  onChange: (code: string) => void;
}

/**
 * The authenticator code as one box per digit: typing moves to the next box, Backspace in an
 * empty box to the previous one, and a pasted or autofilled code fills the boxes.
 */
export function CodeBoxes({ value, onChange }: CodeBoxesProps) {
  const boxes = useRef<Array<HTMLInputElement | null>>([]);

  const enter = (index: number, typed: string) => {
    const { code, focus } = enterDigits(value, index, typed);
    onChange(code);
    boxes.current[focus]?.focus();
  };

  return (
    <div role="group" aria-label="Authenticator code" className="flex justify-between gap-2">
      {Array.from({ length: CODE_LENGTH }, (_, index) => {
        const digit = (value[index] ?? '').trim();
        return (
          <input
            key={index}
            ref={(element) => {
              boxes.current[index] = element;
            }}
            value={digit}
            aria-label={`Digit ${index + 1} of ${CODE_LENGTH}`}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            autoFocus={index === 0}
            // No maxLength: an autofilled code ("123 456") arrives whole, and enterDigits spreads
            // it one digit per box.
            onFocus={(event) => event.target.select()}
            onPaste={(event) => {
              event.preventDefault();
              enter(index, event.clipboardData.getData('text'));
            }}
            onChange={(event) => enter(index, typedIntoBox(digit, event.target.value))}
            onKeyDown={(event) => {
              if (event.key === 'Backspace' && digit === '' && index > 0) {
                event.preventDefault();
                enter(index - 1, '');
              }
            }}
            className={`${INPUT_CLASS} h-12 w-full max-w-12 px-0 text-center font-display text-xl tabular-nums`}
          />
        );
      })}
    </div>
  );
}
