'use client';

import { Icon } from '@/components/app-shell/icon';
import {
  DANGER_BUTTON_CLASS,
  ICON_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';
import { useActionState } from 'react';
import { FieldError } from '@/components/form';
import type { ActionResult } from '@/server/actions';

interface ConfirmActionButtonProps {
  label: string;
  /** Accessible name when the label alone is ambiguous (one button per table row). */
  ariaLabel?: string;
  /** Asked with `window.confirm` before the action runs. */
  confirmMessage: string;
  /**
   * `danger` for Delete (the default), `row` for Delete in a table's row, drawn as a trash can
   * named by `ariaLabel`, `secondary` for an action that can be done again (Undo import).
   */
  look?: 'danger' | 'row' | 'secondary';
  action: (previous: ActionResult | null) => Promise<ActionResult>;
}

const LOOK_CLASS = {
  danger: DANGER_BUTTON_CLASS,
  row: ICON_BUTTON_CLASS.danger,
  secondary: SECONDARY_BUTTON_CLASS,
} as const;

/** A button that runs a destructive server action after the user confirms it. */
export function ConfirmActionButton({
  label,
  ariaLabel,
  confirmMessage,
  look = 'danger',
  action,
}: ConfirmActionButtonProps) {
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
      className="flex flex-col gap-1"
    >
      <div className="flex">
        <button
          type="submit"
          aria-label={ariaLabel}
          disabled={isPending}
          title={look === 'row' ? label : undefined}
          className={LOOK_CLASS[look]}
        >
          {look === 'row' ? <Icon name="trash" /> : label}
        </button>
      </div>
      {state && !state.ok && <FieldError message={state.error} />}
    </form>
  );
}
