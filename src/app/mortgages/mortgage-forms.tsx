'use client';

import { useActionState } from 'react';
import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { DateInputField } from '@/components/date-field';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { Button } from '@/components/ui/button';
import { useFormatter } from '@/components/formatter-provider';
import { addHref } from '@/lib/add-param';
import type { ActionResult } from '@/server/actions';
import { RATE_TYPE_LABELS, RATE_TYPES } from '@/server/services/mortgages/input';
import { basisPointsText } from '@/lib/mortgages/basis-points';
import type {
  Mortgage,
  PledgeCandidate,
  TrancheCandidate,
  TrancheTerms,
} from '@/server/services/mortgages';
import type { RealEstate } from '@/server/services/real-estate';
import {
  addTrancheAction,
  changeMortgageRealEstateAction,
  createMortgageAction,
  deleteTrancheAction,
  pledgeAccountAction,
  renameMortgageAction,
  unpledgeAccountAction,
  updateTrancheTermsAction,
} from './actions';
import { MissingPrerequisite } from '@/components/missing-prerequisite';
import { MORTGAGES_PATH } from '@/lib/mortgages/links';

const NAME_MAX_LENGTH = 100;

/** Each Real Estate as an option, by name. */
function realEstateOptions(realEstate: readonly RealEstate[]): { value: string; label: string }[] {
  return realEstate.map((item) => ({ value: item.id, label: item.name }));
}

/**
 * The Add drawer's Mortgage form: its name and the Real Estate it is secured on, required, so with
 * no Real Estate yet the drawer links to adding one instead. Once created, the drawer closes and
 * the page announces it.
 */
export function CreateMortgageForm({ realEstate }: { realEstate: readonly RealEstate[] }) {
  if (realEstate.length === 0) {
    return (
      <MissingPrerequisite
        href={addHref(MORTGAGES_PATH, '', 'real-estate')}
        action="Add Real Estate"
      >
        A Mortgage is secured on a Real Estate, and there is none yet.
      </MissingPrerequisite>
    );
  }
  return <CreateMortgageFields realEstate={realEstate} />;
}

function CreateMortgageFields({ realEstate }: { realEstate: readonly RealEstate[] }) {
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Mortgage> | null, formData: FormData) => {
      const result = await createMortgageAction(previous, formData);
      if (result.ok) finish({ announce: `Mortgage ${result.data.name} added.` });
      return result;
    },
    null,
  );
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Mortgage name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
      />
      <ChoiceField
        label="Real Estate"
        name="realEstateId"
        required
        placeholder="Choose the Real Estate it is secured on"
        options={realEstateOptions(realEstate)}
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface ChangeRealEstateFormProps {
  mortgageId: string;
  /** The Real Estate it names now; null for a Mortgage that names none yet. */
  currentId: string | null;
  realEstate: readonly RealEstate[];
}

/** Chooses the Real Estate a Mortgage is secured on, or links one that names none yet. */
export function ChangeRealEstateForm({
  mortgageId,
  currentId,
  realEstate,
}: ChangeRealEstateFormProps) {
  if (realEstate.length === 0) {
    return (
      <p className="text-sm text-muted">
        No Real Estate yet. Name one in the Real Estate section of the Mortgages page first.
      </p>
    );
  }
  return (
    <ActionForm
      action={changeMortgageRealEstateAction.bind(null, mortgageId)}
      label="Real Estate of the Mortgage"
      successMessage={currentId === null ? 'Linked.' : 'Changed.'}
    >
      <ChoiceField
        label="Real Estate"
        name="realEstateId"
        required
        defaultValue={currentId ?? ''}
        placeholder="Choose the Real Estate"
        options={realEstateOptions(realEstate)}
      />
      <SubmitButton isPending={false}>{currentId === null ? 'Link' : 'Change'}</SubmitButton>
    </ActionForm>
  );
}

export function RenameMortgageForm({ mortgage }: { mortgage: Mortgage }) {
  return (
    <ActionForm
      action={renameMortgageAction.bind(null, mortgage.id)}
      label="Rename Mortgage"
      successMessage="Renamed."
    >
      <TextField
        label="Name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        defaultValue={mortgage.name}
      />
      <SubmitButton isPending={false}>Rename</SubmitButton>
    </ActionForm>
  );
}

const RATE_TYPE_OPTIONS = RATE_TYPES.map((type) => ({
  value: type,
  label: RATE_TYPE_LABELS[type],
}));

/** A Tranche of the Mortgage a new Tranche may replace (a Refinancing in the same Account). */
interface ReplaceableTranche {
  id: string;
  name: string;
  isClosed: boolean;
}

interface AddTrancheFormProps {
  /** The Mortgage the Tranche is added to, fixed and shown read-only. */
  mortgage: Mortgage;
  candidates: readonly TrancheCandidate[];
  /** The Mortgage's Tranches, the open ones offered as replaced by the new one. */
  tranches: readonly ReplaceableTranche[];
}

/** The Accounts page's Add drawer for a loan Account, where a missing one is added. */
const ADD_LOAN_ACCOUNT_HREF = addHref(
  '/accounts',
  new URLSearchParams({ kind: 'loan' }),
  'account',
);

/**
 * The Add drawer's Tranche form, the Mortgage fixed: a Tranche held in a loan Account (ADR-0043),
 * its terms and its amount borrowed, positive. The Account's own opening balance and Transactions
 * stay as they are. A Tranche replacing another in the same Account takes over its balance on the
 * start date. With no loan Account free to hold it, the drawer links to adding one instead.
 */
export function AddTrancheForm({ mortgage, candidates, tranches }: AddTrancheFormProps) {
  if (candidates.length === 0) {
    return (
      <MissingPrerequisite href={ADD_LOAN_ACCOUNT_HREF} action="Add Account">
        No loan Account is free to hold a Tranche: each holds another Mortgage&rsquo;s Tranches, or
        there is none yet.
      </MissingPrerequisite>
    );
  }
  return <AddTrancheFields mortgage={mortgage} candidates={candidates} tranches={tranches} />;
}

function AddTrancheFields({ mortgage, candidates, tranches }: AddTrancheFormProps) {
  const fmt = useFormatter();
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<TrancheTerms> | null, formData: FormData) => {
      const result = await addTrancheAction(mortgage.id, previous, formData);
      if (result.ok) {
        const account = candidates.find((candidate) => candidate.id === result.data.accountId);
        finish({ announce: `Tranche ${account?.name ?? ''} added.` });
      }
      return result;
    },
    null,
  );
  const accountOptions = candidates.map((account) => ({
    value: account.id,
    label: `${account.name} · ${account.bankName} (${account.currency})`,
  }));
  const open = tranches.filter((tranche) => !tranche.isClosed);
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Mortgage" value={mortgage.name} readOnly />
      <ChoiceField
        label="Loan Account"
        name="accountId"
        required
        defaultValue={accountOptions[0]?.value}
        options={accountOptions}
      />
      <ChoiceField
        label="Rate type"
        name="rateType"
        required
        defaultValue={RATE_TYPE_OPTIONS[0]?.value}
        options={RATE_TYPE_OPTIONS}
      />
      <TextField
        label="Rate (%)"
        name="rate"
        required
        inputMode="decimal"
        placeholder={basisPointsText(125, fmt.settings.numberFormat)}
        hint="The fixed rate, or for SARON the bank's margin."
      />
      <TextField
        label="Amount borrowed"
        name="amountBorrowed"
        inputMode="decimal"
        // Whole units: valid in any loan Account's Currency, chosen above.
        placeholder={fmt.amount(50_000_000, { isWhole: true })}
        hint={
          open.length > 0
            ? 'In the loan Account’s Currency. Blank when it replaces a Tranche: it takes over that one’s balance.'
            : 'In the loan Account’s Currency.'
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <DateInputField label="Start date" name="startDate" required />
        <DateInputField label="Maturity date" name="maturityDate" hint="Optional for SARON." />
      </div>
      {open.length > 0 && (
        <ChoiceField
          label="Replaces Tranche (optional)"
          name="replacesTrancheId"
          defaultValue=""
          options={[
            { value: '', label: 'None' },
            ...open.map((tranche) => ({ value: tranche.id, label: tranche.name })),
          ]}
        />
      )}
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface EditTrancheTermsFormProps {
  mortgageId: string;
  tranche: TrancheTerms & { name: string; currency: string };
}

/**
 * Edits a Tranche's terms, its current ones filled in: rate type, rate, start and Maturity dates
 * and amount borrowed.
 */
export function EditTrancheTermsForm({ mortgageId, tranche }: EditTrancheTermsFormProps) {
  const fmt = useFormatter();
  const { numberFormat } = fmt.settings;
  return (
    <ActionForm
      action={updateTrancheTermsAction.bind(null, mortgageId, tranche.id, tranche.currency)}
      label={`Edit ${tranche.name} terms`}
      successMessage="Terms saved."
      className="grid gap-3 sm:grid-cols-2"
    >
      <ChoiceField
        label="Rate type"
        name="rateType"
        required
        options={RATE_TYPE_OPTIONS}
        defaultValue={tranche.rateType}
      />
      <TextField
        label="Rate (%)"
        name="rate"
        required
        inputMode="decimal"
        defaultValue={basisPointsText(tranche.rateBasisPoints, numberFormat)}
        hint="The fixed rate, or for SARON the bank's margin."
      />
      <TextField
        label="Amount borrowed"
        name="amountBorrowed"
        required
        inputMode="decimal"
        // In the Tranche's Currency's decimals, as the action reads it back.
        defaultValue={fmt.amount(tranche.amountBorrowedMinor, {
          currency: tranche.currency,
          hasCurrencyCode: false,
        })}
      />
      <DateInputField
        label="Start date"
        name="startDate"
        required
        defaultValue={tranche.startDate}
      />
      <DateInputField
        label="Maturity date"
        name="maturityDate"
        defaultValue={tranche.maturityDate ?? ''}
        hint="Optional for SARON."
      />
      <div className="self-end">
        <SubmitButton isPending={false}>Save terms</SubmitButton>
      </div>
    </ActionForm>
  );
}

interface PledgeFormProps {
  mortgageId: string;
  candidates: readonly PledgeCandidate[];
}

/** Pledges a whole 3a Account pledged to no Mortgage yet to this one. */
export function PledgeForm({ mortgageId, candidates }: PledgeFormProps) {
  if (candidates.length === 0) {
    return <p className="text-sm text-muted">No 3a Account left to pledge.</p>;
  }
  const accountOptions = candidates.map((account) => ({
    value: account.id,
    label: `${account.name} · ${account.bankName} (${account.currency})`,
  }));
  return (
    <ActionForm
      action={pledgeAccountAction.bind(null, mortgageId)}
      label="Pledge a 3a"
      successMessage="3a pledged."
      className="flex flex-wrap items-end gap-3"
    >
      <ChoiceField
        label="3a Account"
        name="accountId"
        required
        defaultValue={accountOptions[0]?.value}
        options={accountOptions}
      />
      <SubmitButton isPending={false}>Pledge</SubmitButton>
    </ActionForm>
  );
}

interface UnpledgeButtonProps {
  mortgageId: string;
  account: { accountId: string; accountName: string };
}

/** Releases the pledge of one 3a Account. */
export function UnpledgeButton({ mortgageId, account }: UnpledgeButtonProps) {
  return (
    <ActionForm
      action={unpledgeAccountAction.bind(null, mortgageId, account.accountId)}
      label={`Unpledge ${account.accountName}`}
    >
      <Button type="submit" variant="secondary" size="sm">
        Unpledge
      </Button>
    </ActionForm>
  );
}

interface DeleteTrancheButtonProps {
  mortgageId: string;
  tranche: { id: string; name: string };
}

/**
 * Deletes a Tranche entered by mistake, after a confirmation; says why when something still
 * names it.
 */
export function DeleteTrancheButton({ mortgageId, tranche }: DeleteTrancheButtonProps) {
  return (
    <ActionForm
      action={deleteTrancheAction.bind(null, mortgageId, tranche.id)}
      label={`Delete ${tranche.name}`}
      confirmMessage={`Delete the Tranche ${tranche.name}? Its loan Account and Transactions stay as they are.`}
    >
      <Button type="submit" variant="destructive">
        Delete Tranche
      </Button>
    </ActionForm>
  );
}
