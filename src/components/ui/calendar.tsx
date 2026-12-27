'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { DayPicker, getDefaultClassNames, type DayButton } from 'react-day-picker';
import { Icon } from '../app-shell/icon';
import { cn } from '@/lib/utils';
import { buttonVariants } from './button';

/**
 * shadcn/ui's Calendar (react-day-picker) in the app's tokens: no fill of its own, so it takes
 * the floating layer's it sits in; month steps are ghost buttons; today is in the accent
 * (`accent-tint`), the chosen day is the ink fill of the main action. Arrow keys walk the days,
 * Page Up / Page Down the months, Enter picks one.
 */
export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  components,
  ...props
}: ComponentProps<typeof DayPicker>) {
  const defaults = getDefaultClassNames();
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        'w-fit text-ink [--cell-size:--spacing(8)] pointer-coarse:[--cell-size:--spacing(11)]',
        className,
      )}
      classNames={{
        root: cn('w-fit', defaults.root),
        months: cn('relative flex flex-col gap-4', defaults.months),
        month: cn('flex w-full flex-col gap-3', defaults.month),
        nav: cn(
          'absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1',
          defaults.nav,
        ),
        button_previous: cn(
          buttonVariants({ variant: 'ghost' }),
          'size-(--cell-size) p-0 select-none aria-disabled:text-faint',
          defaults.button_previous,
        ),
        button_next: cn(
          buttonVariants({ variant: 'ghost' }),
          'size-(--cell-size) p-0 select-none aria-disabled:text-faint',
          defaults.button_next,
        ),
        month_caption: cn(
          'flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)',
          defaults.month_caption,
        ),
        caption_label: cn('text-sm font-medium select-none', defaults.caption_label),
        month_grid: cn('w-full border-collapse', defaults.month_grid),
        weekdays: cn('flex', defaults.weekdays),
        weekday: cn('flex-1 text-xs font-normal text-muted select-none', defaults.weekday),
        week: cn('mt-1 flex w-full', defaults.week),
        day: cn('relative aspect-square h-full w-full p-0 text-center select-none', defaults.day),
        today: cn('rounded-md bg-accent-tint text-accent-ink', defaults.today),
        outside: cn('text-muted', defaults.outside),
        disabled: cn('text-faint', defaults.disabled),
        hidden: cn('invisible', defaults.hidden),
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => (
          <Icon
            name={
              orientation === 'left'
                ? 'collapse'
                : orientation === 'right'
                  ? 'expand'
                  : 'chevronDown'
            }
            className="size-4"
          />
        ),
        DayButton: CalendarDayButton,
        ...components,
      }}
      {...props}
    />
  );
}

/** One day: quiet until hovered, the ink fill once chosen; focused when the keys reach it. */
export function CalendarDayButton({
  className,
  day: _day,
  modifiers,
  ...props
}: ComponentProps<typeof DayButton>) {
  const defaults = getDefaultClassNames();
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);

  return (
    <button
      ref={ref}
      type="button"
      data-selected-single={modifiers.selected || undefined}
      className={cn(
        'flex aspect-square w-full min-w-(--cell-size) cursor-pointer items-center justify-center rounded-md text-sm tabular-nums hover:bg-sunken hover:text-ink data-[selected-single=true]:bg-ink data-[selected-single=true]:text-paper',
        defaults.day_button,
        className,
      )}
      {...props}
    />
  );
}
