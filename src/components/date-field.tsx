'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/app-shell/icon';
import { useFormatter } from '@/components/formatter-provider';
import { parseDate } from '@/lib/format/parse-date';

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
 * A date typed in the user's date format (Settings), not the browser's, with the browser's
 * calendar behind a button. The form submits the ISO date under `name`. A date it cannot read
 * keeps the form from submitting and says how to type one.
 */
export function DateField({ id, label, name, value, className }: DateFieldProps) {
  const fmt = useFormatter();
  const { dateFormat } = fmt.settings;
  const [text, setText] = useState(value ? fmt.date(value) : '');
  const field = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const iso = text.trim() === '' ? '' : parseDate(text, dateFormat);
  const isInvalid = iso === null;

  useEffect(() => {
    field.current?.setCustomValidity(isInvalid ? `Type a date like ${dateFormat}.` : '');
  }, [isInvalid, dateFormat]);

  return (
    <div className="relative">
      <input
        ref={field}
        id={id}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={dateFormat}
        inputMode="numeric"
        autoComplete="off"
        aria-invalid={isInvalid || undefined}
        className={`${className} pr-9`}
      />
      <input type="hidden" name={name} value={iso ?? ''} />
      {/* The browser's calendar, opened by the button; it writes the date in the user's format. */}
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={iso ?? ''}
        onChange={(event) => setText(event.target.value ? fmt.date(event.target.value) : '')}
        className="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
      />
      <button
        type="button"
        aria-label={`${label} on a calendar`}
        onClick={() => picker.current?.showPicker()}
        className="absolute inset-y-0 right-0 grid w-9 place-items-center rounded-r-md text-muted hover:text-ink pointer-coarse:w-11"
      >
        <Icon name="calendar" />
      </button>
    </div>
  );
}
