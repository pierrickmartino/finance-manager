'use client';

import type { ComponentProps } from 'react';
import { Select as SelectPrimitive } from 'radix-ui';
import { Icon } from '../app-shell/icon';
import { cn } from '@/lib/utils';
import { INPUT_CLASS, POPOVER_CLASS } from '../surface';

/**
 * shadcn/ui's Select (Radix): a trigger in the app's control look and a floating list of options
 * (`POPOVER_CLASS`). It submits through a hidden native select, so `name` works in a `<form>`.
 * Radix forbids an item whose `value` is `''`: show "nothing chosen" as the trigger's
 * `placeholder`, and give a real "none" choice a value of its own.
 *
 * Compose: `<Select name><SelectTrigger id aria-label?><SelectValue placeholder /></SelectTrigger>
 * <SelectContent><SelectItem value>…</SelectItem></SelectContent></Select>`.
 */
export function Select(props: ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

/** A labelled group of options (`SelectLabel` names it). */
export function SelectGroup(props: ComponentProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

/** The chosen option's text in the trigger, or `placeholder` (in `muted`) while none is. */
export function SelectValue(props: ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

/** The control itself: `INPUT_CLASS` with a chevron; name it with a `Label`'s `htmlFor`. */
export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        INPUT_CLASS,
        'touch-target flex items-center justify-between gap-2 text-left whitespace-nowrap data-[placeholder]:text-muted *:data-[slot=select-value]:line-clamp-1',
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <Icon name="chevronDown" className="size-4 shrink-0 text-muted" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

/**
 * The floating list of options, under the trigger and at least as wide. Drawn in `container`
 * when given (inside a modal `<dialog>`, which makes the rest of the page inert), else in `body`.
 */
export function SelectContent({
  className,
  children,
  position = 'popper',
  container,
  ...props
}: ComponentProps<typeof SelectPrimitive.Content> & { container?: HTMLElement | null }) {
  return (
    <SelectPrimitive.Portal container={container}>
      <SelectPrimitive.Content
        data-slot="select-content"
        className={cn(
          POPOVER_CLASS,
          'relative z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-x-hidden overflow-y-auto p-1',
          className,
        )}
        position={position}
        sideOffset={4}
        {...props}
      >
        <SelectPrimitive.ScrollUpButton className="flex items-center justify-center py-1">
          <Icon name="chevronUp" className="size-4" />
        </SelectPrimitive.ScrollUpButton>
        <SelectPrimitive.Viewport>{children}</SelectPrimitive.Viewport>
        <SelectPrimitive.ScrollDownButton className="flex items-center justify-center py-1">
          <Icon name="chevronDown" className="size-4" />
        </SelectPrimitive.ScrollDownButton>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

/** A group's name over its options: a quiet group label. */
export function SelectLabel({ className, ...props }: ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn('px-2 py-2 text-xs font-medium text-muted', className)}
      {...props}
    />
  );
}

/** One option: `sunken` while highlighted, a tick at its right while chosen. */
export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        'relative flex w-full cursor-default min-h-8 items-center rounded-md py-1 pr-8 pl-2 text-sm pointer-coarse:py-3 outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:text-faint data-[highlighted]:bg-sunken',
        className,
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Icon name="check" className="size-4 text-accent-ink" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

/** A `rule` line between groups of options. */
export function SelectSeparator({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn('pointer-events-none -mx-1 my-1 h-px bg-rule', className)}
      {...props}
    />
  );
}
