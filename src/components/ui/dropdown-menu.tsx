'use client';

import type { ComponentProps } from 'react';
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { POPOVER_CLASS } from '../surface';

/**
 * shadcn/ui's DropdownMenu (Radix): a menu of actions floating under its trigger
 * (`POPOVER_CLASS`), walked with the arrow keys, closed by Esc or a click outside, focus back on
 * the trigger. Only the parts the app uses so far; add the others from shadcn as they are needed.
 *
 * Compose: `<DropdownMenu><DropdownMenuTrigger asChild><Button/></DropdownMenuTrigger>
 * <DropdownMenuContent align="end"><DropdownMenuItem asChild><Link/></DropdownMenuItem>
 * </DropdownMenuContent></DropdownMenu>`.
 */
export function DropdownMenu(props: ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

/** What opens the menu; with `asChild`, the app's own button or link. */
export function DropdownMenuTrigger(props: ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  return <DropdownMenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

/** The floating panel of items, 4px under the trigger. */
export function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={cn(
          POPOVER_CLASS,
          'z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-40 overflow-x-hidden overflow-y-auto p-1',
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

/** Items that belong together, named by a `DropdownMenuLabel`. */
export function DropdownMenuGroup(props: ComponentProps<typeof DropdownMenuPrimitive.Group>) {
  return <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

/** One action: `sunken` while highlighted (by pointer or keys). With `asChild`, a link. */
export function DropdownMenuItem({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Item>) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      className={cn(
        'relative flex cursor-default min-h-8 items-center gap-2 rounded-md px-2 py-1 text-sm text-ink pointer-coarse:py-3 outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:text-faint data-[highlighted]:bg-sunken [&_svg]:pointer-events-none [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  );
}

/** A quiet name over a group of items. */
export function DropdownMenuLabel({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Label>) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      className={cn('px-2 py-2 text-xs font-medium text-muted', className)}
      {...props}
    />
  );
}

/** A `rule` line between groups of items. */
export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn('-mx-1 my-1 h-px bg-rule', className)}
      {...props}
    />
  );
}
