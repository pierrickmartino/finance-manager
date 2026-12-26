'use client';

import type { ComponentProps } from 'react';
import { Drawer as DrawerPrimitive } from 'vaul';
import { cn } from '@/lib/utils';
import { BACKDROP_CLASS, DRAWER_LOOK_CLASS } from '../surface';

/**
 * shadcn/ui's Drawer (vaul, on a Radix dialog): a panel that slides in from an edge over a
 * dimmed page, swiped back to close on a touch screen. It is a modal dialog: focus moves in and stays
 * while open, Esc and a click on the dimmed page close it, and it is named by its `DrawerTitle`.
 * The app draws it at the right only (the Add drawer, ADR-0058): `DRAWER_LOOK_CLASS` over
 * `BACKDROP_CLASS`. Its slide follows the navigation motion and stops under
 * reduced motion (`globals.css`).
 */
export function Drawer(props: ComponentProps<typeof DrawerPrimitive.Root>) {
  // vaul leaves focus on the page behind unless told otherwise (`autoFocus`).
  return <DrawerPrimitive.Root data-slot="drawer" direction="right" autoFocus {...props} />;
}

/** Closes the drawer when activated; with `asChild`, the app's own button. */
export function DrawerClose(props: ComponentProps<typeof DrawerPrimitive.Close>) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

/** The dim behind the drawer; a click on it closes the drawer. */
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
 * The panel, the screen's full height at its right: a form's width (576px), the whole width on a
 * phone. Lay its content out in columns: it is a flex column.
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
          DRAWER_LOOK_CLASS,
          'fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col',
          className,
        )}
        {...props}
      >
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
