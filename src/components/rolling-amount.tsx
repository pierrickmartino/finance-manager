'use client';

import { motion } from 'motion/react';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const DIGIT_SHARE = 100 / DIGITS.length;

/**
 * One digit: a column of ten moved to the right one behind a one-digit window, a line high so the
 * amount stands where its plain text would.
 */
function RollingDigit({ digit }: { digit: string }) {
  return (
    <span className="relative inline-block h-[1lh] overflow-hidden align-bottom">
      <span className="invisible">{digit}</span>
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col"
        initial={false}
        animate={{ y: `${-Number(digit) * DIGIT_SHARE}%` }}
      >
        {DIGITS.map((value) => (
          <span key={value}>{value}</span>
        ))}
      </motion.span>
    </span>
  );
}

/**
 * A formatted amount whose digits roll to their new value when it changes, so the eye follows
 * which way it went. Assistive technology reads the plain text. How it moves, and that it doesn't
 * under reduced motion, comes from the `MotionConfig` around it.
 */
export function RollingAmount({ text }: { text: string }) {
  const chars = [...text];
  return (
    <span className="inline-block whitespace-pre tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="select-none">
        {chars.map((char, index) => {
          // Keyed from the right, so the units stay the units as the amount gains or loses a digit.
          const place = chars.length - index;
          return /\d/.test(char) ? (
            <RollingDigit key={`digit-${place}`} digit={char} />
          ) : (
            <span key={`mark-${place}`} className="inline-block align-bottom">
              {char}
            </span>
          );
        })}
      </span>
    </span>
  );
}
