'use client';

import { useEffect, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Icon } from '@/components/app-shell/icon';
import { useFormatter } from '@/components/formatter-provider';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { parseDate } from '@/lib/format/parse-date';
import { cn } from '@/lib/utils';

interface DateFieldProps {
  /** The visible field's id, which its label names. */
  id: string;
  /** What the date is, for the calendar button's name ("From", "To"). */
  label: string;
  /** The name the ISO date submits under. */
  name: string;
  /** The ISO date it starts with; blank for none. */
  value: string;
  className: string;
}

/**
 * A date typed in the user's date format (Settings), not the browser's, or picked on a Calendar
 * behind a button. The form submits the ISO date under `name`. A date it cannot read keeps the
 * form from submitting and says how to type one.
 */
export function DateField({ id, label, name, value, className }: DateFieldProps) {
  const fmt = useFormatter();
  const { dateFormat } = fmt.settings;
  const [text, setText] = useState(value ? fmt.date(value) : '');
  const [isPicking, setIsPicking] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const iso = text.trim() === '' ? '' : parseDate(text, dateFormat);
  const isInvalid = iso === null;
  // The Calendar works in local midnights; the typed date, when it reads, is the one it shows.
  const chosen = iso ? parseISO(iso) : undefined;

  useEffect(() => {
    field.current?.setCustomValidity(isInvalid ? `Type a date like ${dateFormat}.` : '');
  }, [isInvalid, dateFormat]);

  function pick(day: Date | undefined) {
    if (day) setText(fmt.date(format(day, 'yyyy-MM-dd')));
    setIsPicking(false);
  }

  return (
    <Popover open={isPicking} onOpenChange={setIsPicking}>
      <PopoverAnchor asChild>
        <div className="relative">
          <Input
            ref={field}
            id={id}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={dateFormat}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={isInvalid || undefined}
            className={cn(className, 'pr-9')}
          />
          <input type="hidden" name={name} value={iso ?? ''} />
          <PopoverTrigger
            type="button"
            aria-label={`${label} on a calendar`}
            className="absolute inset-y-0 right-0 grid w-9 cursor-pointer place-items-center rounded-r-md text-muted hover:text-ink pointer-coarse:w-11"
          >
            <Icon name="calendar" />
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        aria-label={`${label} on a calendar`}
        align="start"
        className="w-auto"
        // The Calendar puts focus on the chosen day (or today) itself, not on its first button.
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <Calendar mode="single" selected={chosen} defaultMonth={chosen} onSelect={pick} autoFocus />
      </PopoverContent>
    </Popover>
  );
}
