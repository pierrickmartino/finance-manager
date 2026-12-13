'use client';

import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { FieldError } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import { confirmationFor, type ConfirmByValue } from './action-form-confirm';

interface ActionFormProps {
  action: (
    previous: ActionResult<unknown> | null,
    formData: FormData,
  ) => Promise<ActionResult<unknown>>;
  /** Accessible name of the form. */
  label: string;
  /** Asked with `window.confirm` before submitting, for destructive actions. */
  confirmMessage?: string;
  /** Asked for the value chosen in one field, in place of `confirmMessage` when it names one. */
  confirmByValue?: ConfirmByValue;
  /** Whether a success closes the `Menu` the form sits in; an error keeps it open to show. */
  isClosingMenuOnSuccess?: boolean;
  /** Announced to a screen reader when the action succeeds: "Renamed." */
  successMessage?: string;
  className?: string;
  children: ReactNode;
}

/**
 * A small form bound to one server action, showing the action's error under it. While the action
 * runs, its fields and buttons are disabled and the form is `aria-busy`, so a second click sends
 * nothing twice.
 */
export function ActionForm({
  action,
  label,
  confirmMessage,
  confirmByValue,
  isClosingMenuOnSuccess = false,
  successMessage,
  className,
  children,
}: ActionFormProps) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state?.ok || !isClosingMenuOnSuccess) return;
    const menu = ref.current?.closest('details');
    if (!menu?.open) return;
    // Focus would be lost with the panel: it goes back to the menu's toggle.
    const hadFocus = menu.contains(document.activeElement);
    menu.open = false;
    if (hadFocus) menu.querySelector('summary')?.focus();
  }, [state, isClosingMenuOnSuccess]);

  return (
    <form
      ref={ref}
      action={formAction}
      aria-label={label}
      onSubmit={(event) => {
        const question = confirmationFor(
          { confirmMessage, confirmByValue },
          new FormData(event.currentTarget),
        );
        if (question && !window.confirm(question)) event.preventDefault();
      }}
      className="flex flex-col gap-1"
    >
      <PendingFields className={className ?? 'flex flex-wrap items-end gap-2'}>
        {children}
      </PendingFields>
      {state && !state.ok && <FieldError message={state.error} />}
      {successMessage && (
        <p role="status" className="sr-only">
          {state?.ok ? successMessage : ''}
        </p>
      )}
    </form>
  );
}

/** The form's fields, disabled while its action runs. */
function PendingFields({ className, children }: { className: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <fieldset
      disabled={pending}
      aria-busy={pending || undefined}
      className={`min-w-0 ${className}`}
    >
      {children}
    </fieldset>
  );
}
