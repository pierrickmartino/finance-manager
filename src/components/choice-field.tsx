'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { FieldMessage } from './form';
import { Label } from './ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from './ui/select';

/** The item value standing for a real "none" choice (`''`), which Radix forbids as an item's. */
const NONE_ITEM = '__none__';

const toItem = (value: string) => (value === '' ? NONE_ITEM : value);
const fromItem = (item: string) => (item === NONE_ITEM ? '' : item);

/** One option; options naming the same `group` are listed together under its name. */
export interface ChoiceOption {
  value: string;
  label: string;
  group?: string;
}

interface ChoiceFieldProps {
  label: string;
  /** Names the field for assistive technology only, where a column header or the row says it. */
  isLabelHidden?: boolean;
  /**
   * The name the choice submits under; leave it out for a field a form reads from its state (its
   * changes still reach the form, as `change` events).
   */
  name?: string;
  options: ReadonlyArray<ChoiceOption>;
  /** The value chosen to start with; `''` shows `placeholder` unless an option has that value. */
  defaultValue?: string;
  /** The chosen value, for a field its form holds in state (with `onValueChange`). */
  value?: string;
  /** After each choice, with the chosen value. */
  onValueChange?: (value: string) => void;
  /** Shown while nothing is chosen ("Choose a Bank…"); not itself a choice. */
  placeholder?: string;
  /**
   * A choice is needed before the form submits: submitting without one focuses the field and
   * says so beside it, as the browser does for a native select (unless the form is `noValidate`).
   */
  required?: boolean;
  disabled?: boolean;
  /** Focuses the field once it is drawn (a Bulk edit panel's picker). */
  autoFocus?: boolean;
  /** A line under the field answering what it asks for, read with it. */
  hint?: string;
  /** What is wrong with the choice, shown under the field and marking it invalid. */
  error?: string;
  /** Added to the field's outer box (a width, a grid column). */
  className?: string;
  /** Added to the label (a filter panel's smaller labels). */
  labelClassName?: string;
  /** Added to the control itself (a touch screen's taller target). */
  triggerClassName?: string;
}

/** The groups in the order their first option comes, each with its options. */
function grouped(options: ReadonlyArray<ChoiceOption>) {
  const groups = new Map<string | undefined, ChoiceOption[]>();
  for (const option of options) {
    groups.set(option.group, [...(groups.get(option.group) ?? []), option]);
  }
  return [...groups.entries()];
}

/**
 * A labelled choice among a few options: shadcn's Select (Radix) in the app's control look, with
 * its hint and error beside it as `TextField` has. It submits its value under `name` through a
 * hidden native select that reports each change to the form (as a `change` event), so a form's
 * change handlers and its unsaved-changes check see it. An option whose value is `''` is a real
 * choice ("None (manual)") and submits `''`, as a native select would. Inside a modal `<dialog>`
 * (the Transaction drawer) its list is drawn in the dialog, as the rest of the page is inert.
 */
export function ChoiceField({
  label,
  isLabelHidden = false,
  name,
  options,
  defaultValue = '',
  value: controlled,
  onValueChange,
  placeholder,
  required,
  disabled,
  autoFocus,
  hint,
  error,
  className,
  labelClassName,
  triggerClassName,
}: ChoiceFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : null;
  const [isMissing, setIsMissing] = useState(false);
  const message = error ?? (isMissing ? 'Choose one.' : undefined);
  const errorId = message ? `${id}-error` : null;
  const trigger = useRef<HTMLButtonElement>(null);
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const [changes, setChanges] = useState(0);
  const nativeRef = useRef<HTMLSelectElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<HTMLElement | null>(null);

  useEffect(() => setDialog(box.current?.closest('dialog') ?? null), []);

  // Once the hidden select holds the new value, tell the form, as a user's change would.
  useEffect(() => {
    if (changes > 0) nativeRef.current?.dispatchEvent(new Event('change', { bubbles: true }));
  }, [changes]);

  const hasNoneOption = options.some((option) => option.value === '');
  const shown = value === '' && !hasNoneOption ? '' : toItem(value);
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div ref={box} className={cn('flex flex-col gap-1', className)}>
      <Label htmlFor={id} className={cn(labelClassName, isLabelHidden && 'sr-only')}>
        {label}
      </Label>
      <Select
        value={shown}
        disabled={disabled}
        onValueChange={(item) => {
          const chosen = fromItem(item);
          setOwn(chosen);
          setIsMissing(false);
          setChanges((count) => count + 1);
          onValueChange?.(chosen);
        }}
      >
        <SelectTrigger
          ref={trigger}
          id={id}
          className={triggerClassName}
          autoFocus={autoFocus}
          aria-invalid={message ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={describedBy}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent container={dialog}>
          {grouped(options).map(([group, items]) =>
            group === undefined ? (
              items.map((option) => (
                <SelectItem key={option.value} value={toItem(option.value)}>
                  {option.label}
                </SelectItem>
              ))
            ) : (
              <SelectGroup key={group}>
                <SelectLabel>{group}</SelectLabel>
                {items.map((option) => (
                  <SelectItem key={option.value} value={toItem(option.value)}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ),
          )}
        </SelectContent>
      </Select>
      <select
        ref={nativeRef}
        name={name}
        value={value}
        disabled={disabled}
        required={required && !hasNoneOption}
        onChange={() => {}}
        // The browser can't point at a hidden select: the field says what is missing instead.
        onInvalid={(event) => {
          event.preventDefault();
          setIsMissing(true);
          trigger.current?.focus();
        }}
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
      {hintId && (
        <p id={hintId} className="text-xs font-normal text-pretty text-muted">
          {hint}
        </p>
      )}
      {errorId && <FieldMessage id={errorId} message={message!} />}
    </div>
  );
}
