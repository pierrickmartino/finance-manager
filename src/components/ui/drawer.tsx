'use client';

import type { ComponentProps } from 'react';
import { Drawer as DrawerPrimitive } from 'vaul';
import { cn } from '@/lib/utils';
import { BACKDROP_CLASS, SHEET_CLASS } from '../surface';

/**
 * shadcn/ui's Drawer (vaul, on a Radix dialog): a sheet that rises from an edge over a dimmed
 * page, swiped back to close on a touch screen. It is a modal dialog: focus moves in and stays
 * while open, Esc and a click on the dimmed page close it, and it is named by its `DrawerTitle`.
 * The app draws only the bottom sheet (the Add drawer, ADR-0046): a floating layer
 * (`SHEET_CLASS`) over `BACKDROP_CLASS`. Its slide follows the navigation motion and stops under
 * reduced motion (`globals.css`).
 */
export function Drawer(props: ComponentProps<typeof DrawerPrimitive.Root>) {
  // vaul leaves focus on the page behind unless told otherwise (`autoFocus`).
  return <DrawerPrimitive.Root data-slot="drawer" autoFocus {...props} />;
}

/** Closes the drawer when activated; with `asChild`, the app's own button. */
export function DrawerClose(props: ComponentProps<typeof DrawerPrimitive.Close>) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

/** The dim behind the sheet; a click on it closes the drawer. */
export function DrawerOverlay({
  className,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Overlay>) {
  return (
    <DrawerPrimitive.Overlay
      data-slot="drawer-overlay"
      className={cn('fixed inset-0 z-50', BACKDROP_CLASS, className)}
      {...props}
    />
  );
}

/**
 * The sheet, across the whole width at the bottom, at most 90% of the screen's height, with a
 * grab handle at its top. Lay its content out in columns: it is a flex column.
 */
export function DrawerContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Content>) {
  return (
    <DrawerPrimitive.Portal data-slot="drawer-portal">
      <DrawerOverlay />
      <DrawerPrimitive.Content
        data-slot="drawer-content"
        className={cn(
          SHEET_CLASS,
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col border-b-0',
          className,
        )}
        {...props}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-rule-strong"
        />
        {children}
      </DrawerPrimitive.Content>
    </DrawerPrimitive.Portal>
  );
}

/** The drawer's title, read as the dialog's name. */
export function DrawerTitle({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Title>) {
  return <DrawerPrimitive.Title data-slot="drawer-title" className={className} {...props} />;
}

/** A line under the title, read as the dialog's description. */
export function DrawerDescription({
  className,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Description>) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn('text-sm text-pretty text-muted', className)}
      {...props}
    />
  );
}
