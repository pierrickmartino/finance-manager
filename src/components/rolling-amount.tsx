'use client';

import { motion } from 'motion/react';
import { useState } from 'react';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const DIGIT_SHARE = 100 / DIGITS.length;

const offsetOf = (digit: string) => `${-Number(digit) * DIGIT_SHARE}%`;
const isDigit = (char: string | undefined): char is string =>
  char !== undefined && /^\d$/.test(char);

interface RollingDigitProps {
  digit: string;
  /** The digit it rolls from as it appears. */
  from: string;
}

/** One digit: a column of ten moved to the right one behind a one-digit window. */
function RollingDigit({ digit, from }: RollingDigitProps) {
  return (
    <span className="relative inline-block h-[1.15em] overflow-hidden align-bottom leading-[1.15]">
      <span className="invisible">{digit}</span>
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col"
        initial={{ y: offsetOf(from) }}
        animate={{ y: offsetOf(digit) }}
      >
        {DIGITS.map((value) => (
          <span key={value}>{value}</span>
        ))}
      </motion.span>
    </span>
  );
}

/** What stands still: a mark between two digits, or an amount that has not changed yet. */
const STILL_CLASS = 'inline-block align-bottom leading-[1.15]';

/**
 * A formatted amount whose digits roll to their new value when it changes, so the eye follows
 * which way it went. Until it first changes it is plain text: the digits cost a dozen elements
 * each, and a list may hold hundreds of amounts. Assistive technology always reads the plain text.
 * How it moves, and that it doesn't under reduced motion, comes from the `MotionConfig` around it.
 */
export function RollingAmount({ text }: { text: string }) {
  const [firstText] = useState(text);
  const [hasChanged, setHasChanged] = useState(false);
  if (!hasChanged && text !== firstText) setHasChanged(true);

  if (!hasChanged) {
    return (
      <span className="inline-block whitespace-pre tabular-nums">
        <span className={STILL_CLASS}>{text}</span>
      </span>
    );
  }
  const chars = [...text];
  const firstChars = [...firstText];
  return (
    <span className="inline-block whitespace-pre tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="select-none">
        {chars.map((char, index) => {
          // Keyed from the right, so the units stay the units as the amount gains or loses a digit.
          const place = chars.length - index;
          const first = firstChars[firstChars.length - place];
          return isDigit(char) ? (
            <RollingDigit
              key={`digit-${place}`}
              digit={char}
              from={isDigit(first) ? first : char}
            />
          ) : (
            <span key={`mark-${place}`} className={STILL_CLASS}>
              {char}
            </span>
          );
        })}
      </span>
    </span>
  );
}
