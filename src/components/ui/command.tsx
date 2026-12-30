'use client';

import type { ComponentProps } from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Icon } from '@/components/app-shell/icon';
import { cn } from '@/lib/utils';

/**
 * shadcn/ui's Command (cmdk): a search box over a list of options, walked with the arrow keys,
 * Enter taking the highlighted one (the first, until the keys move it). Drawn without a fill of
 * its own, so it takes the floating layer it sits in (a `PopoverContent`). Only the parts the app
 * uses so far; add the others from shadcn as they are needed.
 *
 * Compose: `<Command><CommandInput/><CommandList><CommandEmpty/><CommandGroup heading>
 * <CommandItem/></CommandGroup></CommandList></Command>`.
 */
export function Command({ className, ...props }: ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn('flex h-full w-full flex-col overflow-hidden text-ink', className)}
      {...props}
    />
  );
}

/** The search box, a `rule` line under it. */
export function CommandInput({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="flex h-9 items-center gap-2 border-b border-rule px-2"
    >
      <Icon name="search" className="size-4 shrink-0 text-muted" />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          'flex h-9 w-full bg-transparent py-2 text-sm text-ink outline-hidden placeholder:text-muted disabled:cursor-not-allowed disabled:text-faint',
          className,
        )}
        {...props}
      />
    </div>
  );
}

/** The options, scrolling past 18rem. */
export function CommandList({ className, ...props }: ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn('max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto', className)}
      {...props}
    />
  );
}

/** Shown in place of the options when nothing matches. */
export function CommandEmpty({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn('px-2 py-2 text-sm text-muted', className)}
      {...props}
    />
  );
}

/** Options that belong together, under a quiet heading that names them. */
export function CommandGroup({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        'overflow-hidden p-1 text-ink [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted',
        className,
      )}
      {...props}
    />
  );
}

/** One option: `sunken` while highlighted (by pointer or keys). */
export function CommandItem({ className, ...props }: ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        'relative flex cursor-default min-h-8 items-center gap-2 rounded-md px-2 py-1 pointer-coarse:py-3 text-sm text-ink outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:text-faint data-[selected=true]:bg-sunken [&_svg]:pointer-events-none [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  );
}
