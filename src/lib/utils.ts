import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Joins class names, a later Tailwind class overriding an earlier one of the same kind (shadcn/ui's
 * `cn`): a primitive's own classes first, then the caller's `className`, which wins.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
