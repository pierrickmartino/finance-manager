'use client';

import { useActionState, useId } from 'react';
import { FieldError, SubmitButton } from '@/components/form';
import type { ActionResult } from '@/server/actions';

interface ImportFileFormProps {
  formatLabel: string;
  action: (previous: ActionResult | null, formData: FormData) => Promise<ActionResult>;
}

/** Uploads a bank file; the server opens its preview. */
export function ImportFileForm({ formatLabel, action }: ImportFileFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const id = useId();

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          Bank file ({formatLabel})
        </label>
        <input
          id={id}
          name="file"
          type="file"
          required
          className="text-sm text-muted pointer-coarse:file:min-h-11 file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-rule-strong file:bg-surface file:px-3 file:py-1 file:min-h-8 file:text-sm file:font-medium file:text-ink hover:file:bg-sunken"
        />
      </div>
      <div>
        <SubmitButton isPending={isPending} tone="secondary">
          Preview import
        </SubmitButton>
      </div>
      {state && !state.ok && <FieldError message={state.error} />}
    </form>
  );
}
