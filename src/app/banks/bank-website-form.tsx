'use client';

import { useActionState } from 'react';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import type { Bank } from '@/server/services/banks';
import { updateBankWebsiteAction } from './actions';

interface BankWebsiteFormProps {
  bankId: string;
  website: string | null;
}

/**
 * A Bank's website, where its logo comes from (GLOSSARY: Bank): set, changed, or cleared by
 * saving it blank. The logo is the site's own icon, fetched from the site by the app (ADR-0026).
 */
export function BankWebsiteForm({ bankId, website }: BankWebsiteFormProps) {
  const [state, formAction, isPending] = useActionState(
    (previous: ActionResult<Bank> | null, formData: FormData) =>
      updateBankWebsiteAction(bankId, previous, formData),
    null,
  );

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <TextField
          label="Website"
          name="website"
          inputMode="url"
          placeholder="ubs.com"
          defaultValue={website ?? ''}
        />
        <SubmitButton isPending={isPending} tone="secondary">
          Save website
        </SubmitButton>
      </div>
      <p className="text-xs text-muted">
        Its logo is the site&apos;s own icon, fetched from the site by this app. Leave blank to show
        its initials.
      </p>
      {state && !state.ok && <FieldError message={state.error} />}
    </form>
  );
}
