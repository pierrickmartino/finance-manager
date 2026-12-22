'use client';

import { BASE_CURRENCY } from '@/lib/currency';
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { useFormatter } from '@/components/formatter-provider';
import { DateInputField } from '@/components/date-field';
import { FieldError, SubmitButton, TextField, type SubmitTone } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_KINDS,
  IMPORT_FORMAT_LABELS,
  IMPORT_FORMATS,
  type AccountKind,
} from '@/lib/accounts/kinds';
import type { Account } from '@/server/services/accounts';
import type { Bank } from '@/server/services/banks';
import type { Holder } from '@/server/services/pension';
import { usePendingGo } from './accounts-pending';
import { createAccountAction } from './actions';
import { currencyChoices } from './currencies';
import { accountFormErrors, missingFieldErrors, withoutField } from './form-errors';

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

/** What the Account form's errors hold, and how a form reports to them. */
interface AccountFormErrors {
  /** By the form's field names. */
  errors: Record<string, string>;
  /** Wraps the fields: the first in error is looked for there. */
  fieldsRef: RefObject<HTMLDivElement | null>;
  /** Clears an edited field's error (a `change` handler around the fields). */
  onChange: (event: FormEvent<HTMLElement>) => void;
  /** Shows the required fields left blank; false when there are some, and nothing is sent. */
  checkMissing: (formData: FormData) => boolean;
  /** Shows the errors of the action's result. */
  settle: (result: ActionResult<Account>) => void;
  /** Bumped by each rejected submit. */
  rejections: number;
}

/**
 * The Account form's errors, beside their fields: the required ones are checked here, so the
 * browser's passing bubble stays away; the action's land by their fields too.
 */
function useAccountFormErrors(): AccountFormErrors {
  const fieldsRef = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rejections, setRejections] = useState(0);

  return {
    errors,
    rejections,
    fieldsRef,
    onChange: (event) => {
      const { name } = event.target as HTMLInputElement;
      if (name in errors) setErrors((current) => withoutField(current, name));
    },
    checkMissing: (formData) => {
      const missing = missingFieldErrors(formData);
      setErrors(missing);
      const isComplete = Object.keys(missing).length === 0;
      if (!isComplete) setRejections((count) => count + 1);
      return isComplete;
    },
    settle: (result) => {
      setErrors(result.ok ? {} : accountFormErrors(result.fieldErrors));
      if (!result.ok) setRejections((count) => count + 1);
    },
  };
}

/**
 * After each rejected submit, once the fields take input again, focus goes to the first field in
 * error, which then reads its message; never while a field is being fixed.
 */
function useFocusOnRejection(
  fieldsRef: RefObject<HTMLDivElement | null>,
  rejections: number,
  isPending: boolean,
): void {
  useEffect(() => {
    if (rejections > 0 && !isPending)
      fieldsRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [fieldsRef, rejections, isPending]);
}

/** A rejection no field shows (a conflict, or a field the form lacks), said under the fields. */
function generalErrorOf(state: ActionResult<Account> | null): string | null {
  return state && !state.ok && Object.keys(accountFormErrors(state.fieldErrors)).length === 0
    ? state.error
    : null;
}

interface AccountFieldsProps {
  banks: Bank[];
  /** Whom a 3a Account can belong to. */
  holders: Holder[];
  errors: Record<string, string>;
  /** Prefills the fields for editing. */
  account?: Account;
  /** A new Account's kind to start with (the kind the list is narrowed to); Current without one. */
  defaultKind?: AccountKind;
}

/**
 * An Account's fields in the order it is set up: where it is and what it is, then where its
 * balance starts, then, apart, what only a statement import needs. Optional fields say so.
 */
function AccountFields({ banks, holders, errors, account, defaultKind }: AccountFieldsProps) {
  const fmt = useFormatter();
  const [kind, setKind] = useState<string>(account?.kind ?? defaultKind ?? 'current');
  const currencies = currencyChoices(account?.currency);
  // A new Account asks for its Bank, unless there is only one to choose from.
  const asksForBank = !account && banks.length > 1;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceField
          label="Bank"
          name="bankId"
          required
          defaultValue={account?.bankId ?? (asksForBank ? '' : banks[0]?.id)}
          placeholder="Choose a Bank…"
          options={banks.map((bank) => ({ value: bank.id, label: bank.name }))}
          error={errors.bankId}
        />
        <TextField
          label="Account name"
          name="name"
          required
          maxLength={100}
          autoComplete="off"
          defaultValue={account?.name}
          error={errors.name}
        />
        <ChoiceField
          label="Kind"
          name="kind"
          value={kind}
          onValueChange={setKind}
          options={KIND_OPTIONS}
          error={errors.kind}
        />
        <ChoiceField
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
        <DateInputField
          label="Opening date (optional)"
          name="openingDate"
          hint="The day that balance stands at. Before it, the Account shows as not open yet."
          defaultValue={account?.openingDate ?? ''}
          error={errors.openingDate}
        />
        {kind === '3a' && (
          <ChoiceField
            label="Holder (optional)"
            name="holderId"
            hint="Whose 3a it is. Holders are added on the Pension page."
            defaultValue={account?.holderId ?? ''}
            options={[
              { value: '', label: 'No holder' },
              ...holders.map((holder) => ({ value: holder.id, label: holder.name })),
            ]}
            error={errors.holderId}
          />
        )}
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
        <ChoiceField
          label="Import format"
          name="importFormat"
          defaultValue={account?.importFormat ?? ''}
          options={FORMAT_OPTIONS}
          error={errors.importFormat}
        />
      </fieldset>
    </>
  );
}

interface AccountFormProps {
  banks: Bank[];
  holders: Holder[];
  /** Prefills the form. */
  account: Account;
  action: AccountAction;
  submitLabel: string;
  /** The submit button's weight; secondary where another form holds the view's main action. */
  submitTone?: SubmitTone;
}

/** An Account's settings, edited where the Account is managed. */
export function AccountForm({
  banks,
  holders,
  account,
  action,
  submitLabel,
  submitTone,
}: AccountFormProps) {
  const { errors, fieldsRef, onChange, checkMissing, settle, rejections } = useAccountFormErrors();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Account> | null, formData: FormData) => {
      const result = await action(previous, formData);
      settle(result);
      return result;
    },
    null,
  );
  useFocusOnRejection(fieldsRef, rejections, isPending);
  const generalError = generalErrorOf(state);

  // Submitted through the action without React's automatic form reset, so a rejected form keeps
  // what the user typed.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (checkMissing(formData)) startTransition(() => formAction(formData));
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
      <div ref={fieldsRef} onChange={onChange} className="flex flex-col gap-3">
        <AccountFields banks={banks} holders={holders} errors={errors} account={account} />
      </div>
      <div>
        <SubmitButton isPending={isPending} tone={submitTone}>
          {submitLabel}
        </SubmitButton>
      </div>
      {generalError && <FieldError message={generalError} />}
      {state?.ok && (
        <p role="status" className="text-sm text-positive">
          Saved.
        </p>
      )}
    </form>
  );
}

interface CreateAccountFormProps {
  banks: Bank[];
  holders: Holder[];
  /** The kind the list is narrowed to: the form's kind to start with. */
  defaultKind?: AccountKind;
}

/**
 * The Add drawer's Account form. Once created, the drawer closes on the new Account, selected
 * right away with focus on its pane's heading (the page held as pending meanwhile), and the page
 * announces it.
 */
export function CreateAccountForm({ banks, holders, defaultKind }: CreateAccountFormProps) {
  const { finish } = useAddDrawer();
  const go = usePendingGo();
  const { errors, fieldsRef, onChange, checkMissing, settle, rejections } = useAccountFormErrors();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Account> | null, formData: FormData) => {
      if (!checkMissing(formData)) return previous;
      const result = await createAccountAction(previous, formData);
      settle(result);
      if (result.ok) {
        const { id, name } = result.data;
        finish({
          announce: `Account ${name} added.`,
          params: { account: id },
          navigate:
            go &&
            ((href) => go(href, { type: 'account', id }, { focusDetail: true, replace: true })),
        });
      }
      return result;
    },
    null,
  );
  useFocusOnRejection(fieldsRef, rejections, isPending);
  const generalError = generalErrorOf(state);

  return (
    <AddDrawerForm action={formAction} isPending={isPending} noValidate>
      <div ref={fieldsRef} onChange={onChange} className="flex flex-col gap-4">
        <AccountFields banks={banks} holders={holders} errors={errors} defaultKind={defaultKind} />
      </div>
      {generalError && <FieldError message={generalError} />}
    </AddDrawerForm>
  );
}
