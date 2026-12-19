'use client';

import type { ComponentProps } from 'react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { Icon } from '../app-shell/icon';
import { cn } from '@/lib/utils';

/**
 * shadcn/ui's Checkbox: a `surface` box in a `rule-strong` edge, filled in `accent-ink` with a
 * dark `paper` tick when checked (the accent marks a control that is on, ADR-0017). A Radix
 * checkbox submits through a hidden native one, so `name` and `value` work in a `<form>`.
 */
export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer size-4 shrink-0 rounded-sm border border-rule-strong bg-surface disabled:cursor-not-allowed disabled:border-faint aria-invalid:border-negative data-[state=checked]:border-accent-ink data-[state=checked]:bg-accent-ink data-[state=checked]:text-paper',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current"
      >
        <Icon name="check" className="size-3.5" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
