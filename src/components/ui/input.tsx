import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { INPUT_CLASS } from '../surface';

/**
 * shadcn/ui's Input in the app's control look (`INPUT_CLASS`): solid `surface`, a `rule-strong`
 * edge, `negative` when `aria-invalid`. Takes every `<input>` prop; `className` adds to the look
 * (a width, say) and wins over it.
 */
export function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return <input type={type} data-slot="input" className={cn(INPUT_CLASS, className)} {...props} />;
}
