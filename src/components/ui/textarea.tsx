import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { INPUT_CLASS } from '../surface';

/**
 * shadcn/ui's Textarea in the app's control look (`INPUT_CLASS`), at least three lines tall and
 * growing with its text where the browser can (`field-sizing-content`).
 */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(INPUT_CLASS, 'field-sizing-content min-h-16 w-full', className)}
      {...props}
    />
  );
}
