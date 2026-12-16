'use client';

import type { ComponentProps } from 'react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { POPOVER_CLASS } from '../surface';

/**
 * shadcn/ui's Popover (Radix): a floating panel (`POPOVER_CLASS`) opened by its trigger. Escape
 * or a click outside closes it and hands focus back to the trigger; it handles the Escape, so a
 * layer around it (a `Menu`, a drawer) stays open.
 *
 * Compose: `<Popover open? onOpenChange?><PopoverTrigger asChild>…</PopoverTrigger>
 * <PopoverContent aria-label>…</PopoverContent></Popover>`.
 */
export function Popover(props: ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

/** What opens it; `asChild` draws a button of its own. */
export function PopoverTrigger(props: ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

/** The floating panel, under the trigger, above every layer (`z-50`). */
export function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(POPOVER_CLASS, 'z-50 w-72 outline-hidden', className)}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

/** Anchors the panel to something other than the trigger. */
export function PopoverAnchor(props: ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}
