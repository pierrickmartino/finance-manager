'use client';

import { CHECK_LABEL_CLASS, WARNING_NOTICE_CLASS } from '@/components/surface';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { useActionState, type ReactNode } from 'react';
import { undecidedLabel, useImportChoices } from './import-choices';
import { FieldError, SubmitButton } from '@/components/form';
import type { ActionResult } from '@/server/actions';

interface CommitImportFormProps {
  /** The proposed opening balance, already formatted; null when none is proposed. */
  proposedOpening: string | null;
  commit: (previous: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  discard: (previous: ActionResult | null) => Promise<ActionResult>;
  /** Extra fields submitted with the commit (the Manual match, near-duplicate and Transfer choices). */
  children?: ReactNode;
}

export function CommitImportForm({
  proposedOpening,
  commit,
  discard,
  children,
}: CommitImportFormProps) {
  const [commitState, commitAction, isCommitting] = useActionState(commit, null);
  const [discardState, discardAction, isDiscarding] = useActionState(discard, null);
  const { formRef, onFormChange, outcome, undecidedCount } = useImportChoices();
  const error =
    (commitState && !commitState.ok && commitState.error) ||
    (discardState && !discardState.ok && discardState.error);

  return (
    <div className="flex flex-col gap-3 border-t border-rule pt-4">
      <form
        ref={formRef}
        action={commitAction}
        onChange={onFormChange}
        // React resets the form after its action: keep the choices when the commit is refused.
        onReset={(event) => event.preventDefault()}
        className="flex flex-col gap-3"
      >
        {children}
        {proposedOpening && (
          <label className={CHECK_LABEL_CLASS}>
            <Checkbox name="acceptOpeningBalance" defaultChecked />
            Use {proposedOpening} as the Account&apos;s opening balance
          </label>
        )}
        {outcome.endsDormant && (
          <p role="status" className="text-sm">
            This Import adds newer Transactions, so the Account will no longer be Dormant.
          </p>
        )}
        {undecidedCount > 0 && (
          <p className={WARNING_NOTICE_CLASS}>{undecidedLabel(undecidedCount)}</p>
        )}
        <div className="flex gap-3">
          <SubmitButton isPending={isCommitting || isDiscarding}>
            Commit import ({outcome.addedCount} new
            {outcome.linkedCount > 0 && `, ${outcome.linkedCount} linked`})
          </SubmitButton>
          <Button
            type="submit"
            variant="secondary"
            formAction={discardAction}
            formNoValidate
            disabled={isCommitting || isDiscarding}
          >
            Discard
          </Button>
        </div>
      </form>
      {error && <FieldError message={error} />}
    </div>
  );
}
