import { useId, type ComponentProps, type ReactNode } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { INPUT_CLASS } from './surface';

/** A form control's look; kept here for the forms that still draw their own controls. */
export { INPUT_CLASS };

/** A `<label>` that wraps its control: the label's words, then the field below them. */
export const FIELD_LABEL_CLASS = 'flex flex-col gap-1 text-sm font-medium';

/** The ids a field's description reads: its hint, then its error. Undefined when it has neither. */
function describedBy(hintId: string | null, errorId: string | null): string | undefined {
  return [hintId, errorId].filter(Boolean).join(' ') || undefined;
}

/**
 * A field's error, beside it (under its hint): read as the field's description, so focusing the
 * field says it. Not an alert: the form moves focus to the first invalid field instead.
 */
export function FieldMessage({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="text-sm text-negative">
      {message}
    </p>
  );
}

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  label: string;
  /** A line under the field answering what it asks for, read with it by assistive technology. */
  hint?: string;
  /** What is wrong with the value, shown under the field and marking it invalid. */
  error?: string;
}

export function TextField({ label, hint, error, className, ...inputProps }: TextFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hintId, errorId)}
        className={className}
        {...inputProps}
      />
      {hintId && (
        <p id={hintId} className="text-xs text-pretty text-muted">
          {hint}
        </p>
      )}
      {errorId && <FieldMessage id={errorId} message={error!} />}
    </div>
  );
}

interface SelectFieldProps extends Omit<ComponentProps<'select'>, 'id'> {
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  /** What is wrong with the choice, shown under the field and marking it invalid. */
  error?: string;
}

export function SelectField({
  label,
  options,
  error,
  className,
  ...selectProps
}: SelectFieldProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : null;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(null, errorId)}
        className={`${INPUT_CLASS} ${className ?? ''}`}
        {...selectProps}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {errorId && <FieldMessage id={errorId} message={error!} />}
    </div>
  );
}

/** A submit button's weight: the view's main action, or one of its other forms' (one primary per view). */
export type SubmitTone = 'primary' | 'secondary';

interface SubmitButtonProps {
  isPending: boolean;
  tone?: SubmitTone;
  children: ReactNode;
}

export function SubmitButton({ isPending, tone = 'primary', children }: SubmitButtonProps) {
  return (
    <Button
      type="submit"
      disabled={isPending}
      variant={tone === 'primary' ? 'default' : 'secondary'}
    >
      {children}
    </Button>
  );
}

export function FieldError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-negative">
      {message}
    </p>
  );
}
