'use client';

import { useActionState } from 'react';
import { FieldError } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import type { ActionResult } from '@/server/actions';
import type { Account } from '@/server/services/accounts';

const ARCHIVE_QUESTION =
  "Archive this Account? This can't be undone. It stays in History and in past reports.";

interface ArchiveAccountButtonProps {
  action: (previous: ActionResult<Account> | null) => Promise<ActionResult<Account>>;
}

/** Archives the Account, after saying what that keeps and that it can't be undone. */
export function ArchiveAccountButton({ action }: ArchiveAccountButtonProps) {
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(ARCHIVE_QUESTION)) {
          event.preventDefault();
        }
      }}
      className="flex flex-col items-start gap-2 border-t border-rule pt-4"
    >
      <p className="max-w-prose text-sm text-pretty text-muted">
        An archived Account keeps its Transactions, its History and its place in past reports, but
        takes no new Imports or Manual transactions. Archiving can&apos;t be undone.
      </p>
      <button type="submit" disabled={isPending} className={`touch-target ${DANGER_BUTTON_CLASS}`}>
        Archive Account
      </button>
      {state && !state.ok && <FieldError message={state.error} />}
    </form>
  );
}
