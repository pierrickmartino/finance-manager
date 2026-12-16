'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { FieldMessage } from './form';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

/** The item value standing for a real "none" choice (`''`), which Radix forbids as an item's. */
const NONE_ITEM = '__none__';

const toItem = (value: string) => (value === '' ? NONE_ITEM : value);
const fromItem = (item: string) => (item === NONE_ITEM ? '' : item);

interface ChoiceFieldProps {
  label: string;
  name: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  /** The value chosen to start with; `''` shows `placeholder` unless an option has that value. */
  defaultValue?: string;
  /** Shown while nothing is chosen ("Choose a Bank…"); not itself a choice. */
  placeholder?: string;
  /** Said to assistive technology; the form checks it itself, beside the field. */
  required?: boolean;
  /** What is wrong with the choice, shown under the field and marking it invalid. */
  error?: string;
}

/**
 * A labelled choice among a few options: shadcn's Select (Radix) in the app's control look, with
 * its error beside it as `TextField` has. It submits its value under `name` through a hidden
 * native select that reports each change to the form (as a `change` event), so a form's change
 * handlers and its unsaved-changes check see it. An option whose value is `''` is a real choice
 * ("None (manual)") and submits `''`, as a native select would.
 */
export function ChoiceField({
  label,
  name,
  options,
  defaultValue = '',
  placeholder,
  required,
  error,
}: ChoiceFieldProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : null;
  const [value, setValue] = useState(defaultValue);
  const [changes, setChanges] = useState(0);
  const nativeRef = useRef<HTMLSelectElement>(null);

  // Once the hidden select holds the new value, tell the form, as a user's change would.
  useEffect(() => {
    if (changes > 0) nativeRef.current?.dispatchEvent(new Event('change', { bubbles: true }));
  }, [changes]);

  const hasNoneOption = options.some((option) => option.value === '');
  const shown = value === '' && !hasNoneOption ? '' : toItem(value);

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={shown}
        onValueChange={(item) => {
          setValue(fromItem(item));
          setChanges((count) => count + 1);
        }}
      >
        <SelectTrigger
          id={id}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={errorId ?? undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={toItem(option.value)}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <select
        ref={nativeRef}
        name={name}
        value={value}
        onChange={() => {}}
        hidden
        aria-hidden="true"
        tabIndex={-1}
      >
        <option value="" />
        {options
          .filter((option) => option.value !== '')
          .map((option) => (
            <option key={option.value} value={option.value} />
          ))}
      </select>
      {errorId && <FieldMessage id={errorId} message={error!} />}
    </div>
  );
}
