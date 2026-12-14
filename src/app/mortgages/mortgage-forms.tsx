'use client';

import { ActionForm } from '@/components/action-form';
import { SelectField, SubmitButton, TextField } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import { RATE_TYPE_LABELS, RATE_TYPES } from '@/server/services/mortgages/input';
import { SMALL_BUTTON_CLASS } from '@/components/surface';
import { basisPointsText } from '@/lib/mortgages/basis-points';
import type {
  Mortgage,
  PledgeCandidate,
  TrancheCandidate,
  TrancheTerms,
} from '@/server/services/mortgages';
import {
  addTrancheAction,
  createMortgageAction,
  pledgeAccountAction,
  renameMortgageAction,
  unpledgeAccountAction,
  updateTrancheTermsAction,
} from './actions';

const NAME_MAX_LENGTH = 100;

export function CreateMortgageForm() {
  return (
    <ActionForm action={createMortgageAction} label="New Mortgage">
      <TextField label="Mortgage name" name="name" required maxLength={NAME_MAX_LENGTH} />
      <SubmitButton isPending={false}>Add Mortgage</SubmitButton>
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

interface AddTrancheFormProps {
  mortgageId: string;
  candidates: readonly TrancheCandidate[];
}

/** Makes a loan Account in no Mortgage yet a Tranche of this one, with its terms. */
export function AddTrancheForm({ mortgageId, candidates }: AddTrancheFormProps) {
  const fmt = useFormatter();
  if (candidates.length === 0) {
    return (
      <p className="text-sm text-muted">
        Every loan Account is already a Tranche. Add a loan Account on the Accounts page first.
      </p>
    );
  }
  const accountOptions = candidates.map((account) => ({
    value: account.id,
    label: `${account.name} · ${account.bankName} (${account.currency})`,
  }));
  return (
    <ActionForm
      action={addTrancheAction.bind(null, mortgageId)}
      label="Add a Tranche"
      successMessage="Tranche added."
      className="grid gap-3 sm:grid-cols-2"
    >
      <SelectField label="Loan Account" name="accountId" required options={accountOptions} />
      <SelectField label="Rate type" name="rateType" required options={RATE_TYPE_OPTIONS} />
      <TextField
        label="Rate (%)"
        name="rate"
        required
        inputMode="decimal"
        placeholder={basisPointsText(125, fmt.settings.numberFormat)}
        hint="The fixed rate, or for SARON the bank's margin."
      />
      <TextField
        label="Opening balance"
        name="openingBalance"
        inputMode="decimal"
        placeholder={fmt.amount(-50_000_000)}
        hint="The amount borrowed, negative; 0 for a Tranche that borrows by its Refinancing Transfer. Blank for a loan with Balance snapshots: its earliest one opens the Tranche."
      />
      <TextField label="Start date" name="startDate" type="date" required />
      <TextField label="Maturity date" name="maturityDate" type="date" hint="Optional for SARON." />
      <TextField
        label="Opening date (optional)"
        name="openingDate"
        type="date"
        hint="The day the opening balance stands at, when later than the start date. Blank for a loan with Balance snapshots."
      />
      <div className="self-end">
        <SubmitButton isPending={false}>Add Tranche</SubmitButton>
      </div>
    </ActionForm>
  );
}

interface EditTrancheTermsFormProps {
  mortgageId: string;
  tranche: TrancheTerms & { accountName: string };
}

/** Edits a Tranche's terms, its current ones filled in: rate type, rate, start and Maturity dates. */
export function EditTrancheTermsForm({ mortgageId, tranche }: EditTrancheTermsFormProps) {
  const fmt = useFormatter();
  return (
    <ActionForm
      action={updateTrancheTermsAction.bind(null, mortgageId, tranche.accountId)}
      label={`Edit ${tranche.accountName} terms`}
      successMessage="Terms saved."
      className="grid gap-3 sm:grid-cols-2"
    >
      <SelectField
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
        defaultValue={basisPointsText(tranche.rateBasisPoints, fmt.settings.numberFormat)}
        hint="The fixed rate, or for SARON the bank's margin."
      />
      <TextField
        label="Start date"
        name="startDate"
        type="date"
        required
        defaultValue={tranche.startDate}
      />
      <TextField
        label="Maturity date"
        name="maturityDate"
        type="date"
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
      <SelectField label="3a Account" name="accountId" required options={accountOptions} />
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
      <button type="submit" className={SMALL_BUTTON_CLASS}>
        Unpledge
      </button>
    </ActionForm>
  );
}
