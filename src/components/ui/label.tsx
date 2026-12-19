'use client';

import type { ComponentProps } from 'react';
import { Label as LabelPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/**
 * shadcn/ui's Label: a field's name above it, `text-sm` medium `ink`. Pair it with its control by
 * `htmlFor`; it turns `muted` with a disabled control beside it (`peer-disabled`): words, never
 * `faint`.
 */
export function Label({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        'text-sm font-medium select-none peer-disabled:cursor-not-allowed peer-disabled:text-muted',
        className,
      )}
      {...props}
    />
  );
}
