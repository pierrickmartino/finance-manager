'use client';

import { BASE_CURRENCY } from '@/server/services/fx/constants';
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useFormatter } from '@/components/formatter-provider';
import {
  FieldError,
  SelectField,
  SubmitButton,
  TextField,
  type SubmitTone,
} from '@/components/form';
import type { ActionResult } from '@/server/actions';
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_KINDS,
  IMPORT_FORMAT_LABELS,
  IMPORT_FORMATS,
  type AccountKind,
} from '@/server/services/accounts/input';
import type { Account } from '@/server/services/accounts';
import type { Bank } from '@/server/services/banks';
import { accountFormErrors, missingFieldErrors, withoutField } from './form-errors';

/** The Currencies the app has FX rates for (the ECB's EUR rate): CHF and EUR. */
const OFFERED_CURRENCIES = [BASE_CURRENCY, 'EUR'];

const KIND_OPTIONS = ACCOUNT_KINDS.map((kind) => ({
  value: kind,
  label: ACCOUNT_KIND_LABELS[kind],
}));

const FORMAT_OPTIONS = [
  { value: '', label: 'None (manual)' },
  ...IMPORT_FORMATS.map((format) => ({ value: format, label: IMPORT_FORMAT_LABELS[format] })),
];

type AccountAction = (
  previous: ActionResult<Account> | null,
  formData: FormData,
) => Promise<ActionResult<Account>>;

interface AccountFormProps {
  banks: Bank[];
  action: AccountAction;
  submitLabel: string;
  /** The submit button's weight; secondary where another form holds the view's main action. */
  submitTone?: SubmitTone;
  /** Prefills the form for editing. */
  account?: Account;
  /** A new Account's kind to start with (the kind the list is narrowed to); Current without one. */
  defaultKind?: AccountKind;
}

/**
 * An Account's fields in the order it is set up: where it is and what it is, then where its
 * balance starts, then, apart, what only a statement import needs. Optional fields say so.
 */
export function AccountForm({
  banks,
  action,
  submitLabel,
  submitTone,
  account,
  defaultKind,
}: AccountFormProps) {
  const fmt = useFormatter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Bumped by each rejected submit: focus moves then, never while a field is being fixed.
  const [rejections, setRejections] = useState(0);
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Account> | null, formData: FormData) => {
      const result = await action(previous, formData);
      if (result.ok && !account) formRef.current?.reset();
      setErrors(result.ok ? {} : accountFormErrors(result.fieldErrors));
      if (!result.ok) setRejections((count) => count + 1);
      return result;
    },
    null,
  );

  // After a rejected submit, focus goes to the first field in error, which then reads its message.
  useEffect(() => {
    if (rejections > 0)
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [rejections]);

  // The app checks the required fields itself (`noValidate`), so its errors sit beside their
  // fields rather than in the browser's passing bubble; then it submits through the action without
  // React's automatic form reset, so a rejected form keeps what the user typed.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const missing = missingFieldErrors(formData);
    setErrors(missing);
    if (Object.keys(missing).length > 0) {
      setRejections((count) => count + 1);
      return;
    }
    startTransition(() => formAction(formData));
  };

  // Editing a field clears its error.
  const onChange = (event: FormEvent<HTMLFormElement>) => {
    const { name } = event.target as HTMLInputElement;
    if (name in errors) setErrors((current) => withoutField(current, name));
  };

  const currencies = [...new Set([...OFFERED_CURRENCIES, account?.currency ?? BASE_CURRENCY])];
  // A new Account asks for its Bank, unless there is only one to choose from.
  const bankOptions = banks.map((bank) => ({ value: bank.id, label: bank.name }));
  const asksForBank = !account && banks.length > 1;
  // A rejection no field shows (a conflict, or a field the form lacks) is said under the button.
  const generalError =
    state && !state.ok && Object.keys(accountFormErrors(state.fieldErrors)).length === 0
      ? state.error
      : null;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      onChange={onChange}
      className="flex flex-col gap-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Bank"
          name="bankId"
          required
          defaultValue={account?.bankId ?? (asksForBank ? '' : banks[0]?.id)}
          options={
            asksForBank ? [{ value: '', label: 'Choose a Bank…' }, ...bankOptions] : bankOptions
          }
          error={errors.bankId}
        />
        <TextField
          label="Account name"
          name="name"
          required
          maxLength={100}
          defaultValue={account?.name}
          error={errors.name}
        />
        <SelectField
          label="Kind"
          name="kind"
          defaultValue={account?.kind ?? defaultKind}
          options={KIND_OPTIONS}
          error={errors.kind}
        />
        <SelectField
          label="Currency"
          name="currency"
          defaultValue={account?.currency ?? BASE_CURRENCY}
          options={currencies.map((code) => ({ value: code, label: code }))}
          error={errors.currency}
        />
        <TextField
          label="Opening balance (optional)"
          name="openingBalance"
          inputMode="decimal"
          placeholder={fmt.amount(0)}
          hint="Before its first Transaction; 0 when blank. Negative for a loan or a credit card."
          defaultValue={account ? fmt.amount(account.openingBalanceMinor) : ''}
          error={errors.openingBalance}
        />
        <TextField
          label="Opening date (optional)"
          name="openingDate"
          type="date"
          hint="The day that balance stands at. Before it, the Account shows as not open yet."
          defaultValue={account?.openingDate ?? ''}
          error={errors.openingDate}
        />
      </div>
      <fieldset className="grid gap-3 border-t border-rule pt-3 sm:grid-cols-2">
        <legend className="float-left mb-1 text-sm text-muted sm:col-span-2">
          Statement import (optional): for an Account whose bank statements are imported.
        </legend>
        <TextField
          label="IBAN"
          name="iban"
          hint="For example CH93 0076 2011 6238 5295 7; spaces are fine."
          defaultValue={account?.iban ?? ''}
          error={errors.iban}
        />
        <SelectField
          label="Import format"
          name="importFormat"
          defaultValue={account?.importFormat ?? ''}
          options={FORMAT_OPTIONS}
          error={errors.importFormat}
        />
      </fieldset>
      <div>
        <SubmitButton isPending={isPending} tone={submitTone}>
          {submitLabel}
        </SubmitButton>
      </div>
      {generalError && <FieldError message={generalError} />}
      {state?.ok && account && (
        <p role="status" className="text-sm text-positive">
          Saved.
        </p>
      )}
    </form>
  );
}
