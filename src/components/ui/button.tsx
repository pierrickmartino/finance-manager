import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';
import {
  DANGER_BUTTON_CLASS,
  GHOST_BUTTON_CLASS,
  LINK_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '../surface';

/**
 * shadcn/ui's Button variants, drawn with the app's button primitives (`surface.ts`), so a
 * `Button` and a hand-styled button of the same weight look alike. No focus ring of its own: the
 * global `accent-ink` outline shows (docs/design-system/foundations.md, Focus).
 */
export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        /** The view's main action (`PRIMARY_BUTTON_CLASS`): one per view where possible. */
        default: PRIMARY_BUTTON_CLASS,
        /** Every other action (`SECONDARY_BUTTON_CLASS`), such as Cancel. */
        secondary: SECONDARY_BUTTON_CLASS,
        /** shadcn's name for the same: an edged `surface` button. */
        outline: SECONDARY_BUTTON_CLASS,
        /** A quiet action inside a row or toolbar (`GHOST_BUTTON_CLASS`). */
        ghost: GHOST_BUTTON_CLASS,
        /** A button that reads as a link (`LINK_BUTTON_CLASS`). */
        link: LINK_BUTTON_CLASS,
        /** Delete and remove (`DANGER_BUTTON_CLASS`): text only, never a red fill. */
        destructive: DANGER_BUTTON_CLASS,
      },
      size: {
        default: '',
        /** The compact size of dense lists and rows (`SMALL_BUTTON_CLASS`'s). */
        sm: 'touch-target min-h-7 px-2 py-0.5 text-xs pointer-coarse:min-h-7',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  /** Draws the look on its only child (a `Link`, say) instead of a `<button>`. */
  asChild?: boolean;
}

/** A button in one of the app's weights (`variant`) and sizes (`size`). */
export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
