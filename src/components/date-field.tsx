'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Icon } from '@/components/app-shell/icon';
import { useFormatter } from '@/components/formatter-provider';
import { FieldMessage } from '@/components/form';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useClosestDialog } from '@/components/use-closest-dialog';
import { parseDate } from '@/lib/format/parse-date';
import { cn } from '@/lib/utils';

interface DateFieldProps {
  /** The visible field's id, which its label names. */
  id: string;
  /** What the date is, for the calendar button's name ("From", "To"). */
  label: string;
  /** The name the ISO date submits under; leave it out for a field a form reads from its state. */
  name?: string;
  /** The ISO date it starts with; blank for none. */
  value: string;
  className?: string;
  /** The field's name for assistive technology, when no label names it (a Rule condition's). */
  ariaLabel?: string;
  required?: boolean;
  /** Marks the field invalid for a reason found outside it (the server's), beside it. */
  isInvalid?: boolean;
  /** The ids of the lines describing the field (its hint, its error). */
  describedBy?: string;
  /** After each edit, with the ISO date it now reads (blank, or null while it reads none). */
  onValueChange?: (iso: string | null) => void;
}

/**
 * A date typed in the user's date format (Settings), not the browser's, or picked on a Calendar
 * behind a button. The form submits the ISO date under `name`. A date it cannot read keeps the
 * form from submitting and says how to type one.
 */
export function DateField({
  id,
  label,
  name,
  value,
  className,
  required,
  isInvalid: isInvalidElsewhere = false,
  describedBy,
  onValueChange,
  ariaLabel,
}: DateFieldProps) {
  const fmt = useFormatter();
  const { dateFormat } = fmt.settings;
  const [text, setText] = useState(value ? fmt.date(value) : '');
  const [shownValue, setShownValue] = useState(value);
  const [isPicking, setIsPicking] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const dialog = useClosestDialog(field);
  const iso = text.trim() === '' ? '' : parseDate(text, dateFormat);
  // A new value from outside (a Rule's conditions moving up) replaces what is shown; the value
  // this field reported itself leaves the text as typed.
  if (value !== shownValue) {
    setShownValue(value);
    if ((value ?? '') !== (iso ?? '')) setText(value ? fmt.date(value) : '');
  }
  const isInvalid = iso === null;
  // The Calendar works in local midnights; the typed date, when it reads, is the one it shows.
  const chosen = iso ? parseISO(iso) : undefined;

  useEffect(() => {
    field.current?.setCustomValidity(isInvalid ? `Type a date like ${dateFormat}.` : '');
  }, [isInvalid, dateFormat]);

  function edit(next: string) {
    setText(next);
    onValueChange?.(next.trim() === '' ? '' : parseDate(next, dateFormat));
  }

  function pick(day: Date | undefined) {
    if (day) {
      edit(fmt.date(format(day, 'yyyy-MM-dd')));
      // A pick is an edit like a typed one: tell the form, as typing would (its unsaved changes).
      field.current?.dispatchEvent(new Event('input', { bubbles: true }));
    }
    setIsPicking(false);
  }

  return (
    <Popover open={isPicking} onOpenChange={setIsPicking}>
      <PopoverAnchor asChild>
        <div className="relative">
          <Input
            ref={field}
            id={id}
            aria-label={ariaLabel}
            value={text}
            onChange={(event) => edit(event.target.value)}
            placeholder={dateFormat}
            inputMode="numeric"
            autoComplete="off"
            required={required}
            aria-invalid={isInvalid || isInvalidElsewhere || undefined}
            aria-describedby={describedBy}
            className={cn('w-full', className, 'pr-8')}
          />
          {/* An unreadable date submits as typed, for the server to refuse, never as no date. */}
          {name !== undefined && <input type="hidden" name={name} value={iso ?? text} />}
          <PopoverTrigger
            type="button"
            aria-label={`${label} on a calendar`}
            className="absolute inset-y-0 right-0 grid w-9 cursor-pointer place-items-center rounded-r-md text-muted hover:text-ink pointer-coarse:w-11 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:content-['']"
          >
            <Icon name="calendar" />
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        aria-label={`${label} on a calendar`}
        align="start"
        className="w-auto"
        container={dialog}
        // The Calendar puts focus on the chosen day (or today) itself, not on its first button.
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <Calendar mode="single" selected={chosen} defaultMonth={chosen} onSelect={pick} autoFocus />
      </PopoverContent>
    </Popover>
  );
}

interface DateInputFieldProps {
  label: string;
  /** The name the ISO date submits under. */
  name: string;
  /** The ISO date it starts with; blank for none. */
  defaultValue?: string;
  required?: boolean;
  /** A line under the field answering what it asks for, read with it. */
  hint?: string;
  /** What is wrong with the date, shown under the field and marking it invalid. */
  error?: string;
  /** After each edit, with the ISO date it now reads (blank, or null while it reads none). */
  onValueChange?: (iso: string | null) => void;
  className?: string;
}

/**
 * A form's date field: a `Label` over a `DateField`, its hint and error under it as `TextField`
 * has. It submits the ISO date under `name`.
 */
export function DateInputField({
  label,
  name,
  defaultValue = '',
  required,
  hint,
  error,
  onValueChange,
  className,
}: DateInputFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <Label htmlFor={id}>{label}</Label>
      <DateField
        id={id}
        label={label}
        name={name}
        value={defaultValue}
        required={required}
        isInvalid={Boolean(error)}
        describedBy={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        onValueChange={onValueChange}
      />
      {hintId && (
        <p id={hintId} className="text-xs font-normal text-pretty text-muted">
          {hint}
        </p>
      )}
      {errorId && <FieldMessage id={errorId} message={error!} />}
    </div>
  );
}
