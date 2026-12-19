'use client';

import type { ComponentProps } from 'react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { POPOVER_CLASS } from '../surface';

/**
 * shadcn/ui's Popover (Radix): a floating panel (`POPOVER_CLASS`) opened by its trigger. Escape
 * or a click outside closes it and hands focus back to the trigger; it handles the Escape, so a
 * layer around it (a `Menu`, a drawer) stays open. Only the parts the app uses so far; add the
 * others from shadcn as they are needed.
 *
 * Compose: `<Popover open? onOpenChange?><PopoverTrigger asChild>…</PopoverTrigger>
 * <PopoverContent aria-label container?>…</PopoverContent></Popover>`.
 */
export function Popover(props: ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

/** What opens the popover; with `asChild`, the app's own button. */
export function PopoverTrigger(props: ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

interface PopoverContentProps extends ComponentProps<typeof PopoverPrimitive.Content> {
  /**
   * Where the panel is drawn; the page's body by default. Inside a modal `<dialog>` (the
   * Transaction drawer) everything outside the dialog is inert, so the panel must be drawn in it.
   */
  container?: HTMLElement | null;
}

/** The floating panel, 4px under the trigger, above every layer (`z-50`). */
export function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  container,
  ...props
}: PopoverContentProps) {
  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          POPOVER_CLASS,
          'z-50 w-72 origin-(--radix-popover-content-transform-origin) outline-hidden',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

/** Places the popover against something other than its trigger. */
export function PopoverAnchor(props: ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}
