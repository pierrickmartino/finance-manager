'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { DateInputField } from '@/components/date-field';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import { Button } from '@/components/ui/button';
import type { PeriodPreset } from '@/lib/analytics/period';
import { useFormatter } from '@/components/formatter-provider';
import { addAccountHref } from '@/lib/accounts/links';
import { addHref } from '@/lib/add-param';
import { RATE_TYPE_LABELS, RATE_TYPES } from '@/lib/mortgages/rate-types';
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
  createMortgageAction,
  deleteMortgageAction,
  deleteTrancheAction,
  pledgeAccountAction,
  unpledgeAccountAction,
  updateMortgageAction,
  updateTrancheTermsAction,
} from './actions';
import { MissingPrerequisite } from '@/components/missing-prerequisite';
import { MORTGAGES_PATH } from '@/lib/mortgages/links';
import { trancheAddedMessage } from './view';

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

interface MortgageFieldsProps {
  realEstate: readonly RealEstate[];
  /** The Mortgage edited; its Real Estate is null while it names none. */
  mortgage?: { name: string; realEstateId: string | null };
}

/** A Mortgage's fields, the same to add one and to edit it. */
function MortgageFields({ realEstate, mortgage }: MortgageFieldsProps) {
  return (
    <>
      <TextField
        label="Mortgage name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
        defaultValue={mortgage?.name}
      />
      {realEstate.length > 0 && (
        <ChoiceField
          label="Real Estate"
          name="realEstateId"
          // One naming none yet can still be renamed without choosing it.
          required={mortgage?.realEstateId !== null}
          defaultValue={mortgage?.realEstateId ?? undefined}
          placeholder="Choose the Real Estate it is secured on"
          options={realEstateOptions(realEstate)}
        />
      )}
    </>
  );
}

function CreateMortgageFields({ realEstate }: { realEstate: readonly RealEstate[] }) {
  const [state, formAction, isPending] = useCreateAction(createMortgageAction, (mortgage) => ({
    announce: `Mortgage ${mortgage.name} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <MortgageFields realEstate={realEstate} />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface EditMortgageFormProps {
  mortgage: { id: string; name: string; realEstateId: string | null };
  realEstate: readonly RealEstate[];
}

/**
 * The Edit drawer's Mortgage form: its name and the Real Estate it is secured on. With no Real Estate
 * yet, it links to adding one.
 */
export function EditMortgageForm({ mortgage, realEstate }: EditMortgageFormProps) {
  const [state, formAction, isPending] = useSaveAction(
    updateMortgageAction.bind(null, mortgage.id),
    (saved) => ({ announce: `Mortgage ${saved.name} saved.` }),
  );
  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <MortgageFields realEstate={realEstate} mortgage={mortgage} />
      {realEstate.length === 0 && (
        <MissingPrerequisite
          href={addHref(MORTGAGES_PATH, '', 'real-estate')}
          action="Add Real Estate"
          after="first."
        >
          There is no Real Estate yet to secure it on.
        </MissingPrerequisite>
      )}
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}

/**
 * Deletes a Mortgage, after a confirmation; says why when it still has a Tranche or a pledged 3a
 * Account.
 */
export function DeleteMortgageButton({ mortgage }: { mortgage: { id: string; name: string } }) {
  return (
    <ActionForm
      action={deleteMortgageAction.bind(null, mortgage.id)}
      label={`Delete ${mortgage.name}`}
      confirmMessage={`Delete the Mortgage ${mortgage.name}? Its Real Estate stays as it is.`}
    >
      <button type="submit" className={DANGER_BUTTON_CLASS}>
        Delete Mortgage
      </button>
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
const ADD_LOAN_ACCOUNT_HREF = addAccountHref('loan');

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

interface TrancheTermsFieldsProps {
  /** The Tranche edited, its current terms filled in. */
  tranche?: TrancheTerms & { currency: string };
  amountHint?: string;
}

/** A Tranche's terms, the same to add one and to edit it. */
function TrancheTermsFields({ tranche, amountHint }: TrancheTermsFieldsProps) {
  const fmt = useFormatter();
  const { numberFormat } = fmt.settings;
  return (
    <>
      <ChoiceField
        label="Rate type"
        name="rateType"
        required
        defaultValue={tranche?.rateType ?? RATE_TYPE_OPTIONS[0]?.value}
        options={RATE_TYPE_OPTIONS}
      />
      <TextField
        label="Rate (%)"
        name="rate"
        required
        inputMode="decimal"
        placeholder={basisPointsText(125, numberFormat)}
        defaultValue={tranche && basisPointsText(tranche.rateBasisPoints, numberFormat)}
        hint="The fixed rate, or for SARON the bank's margin."
      />
      <TextField
        label="Amount borrowed"
        name="amountBorrowed"
        // Blank only for a new Tranche, which may take over another's balance.
        required={tranche !== undefined}
        inputMode="decimal"
        // Whole units: valid in any loan Account's Currency.
        placeholder={fmt.amount(50_000_000, { isWhole: true })}
        // In the Tranche's Currency's decimals, as the action reads it back.
        defaultValue={
          tranche &&
          fmt.amount(tranche.amountBorrowedMinor, {
            currency: tranche.currency,
            hasCurrencyCode: false,
          })
        }
        hint={amountHint}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <DateInputField
          label="Start date"
          name="startDate"
          required
          defaultValue={tranche?.startDate}
        />
        <DateInputField
          label="Maturity date"
          name="maturityDate"
          defaultValue={tranche?.maturityDate ?? undefined}
          hint="Optional for SARON."
        />
      </div>
    </>
  );
}

function AddTrancheFields({ mortgage, candidates, tranches }: AddTrancheFormProps) {
  const [state, formAction, isPending] = useCreateAction(
    addTrancheAction.bind(null, mortgage.id),
    (tranche) => ({
      announce: trancheAddedMessage(
        candidates.find((candidate) => candidate.id === tranche.accountId)?.name,
      ),
    }),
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
      <TrancheTermsFields
        amountHint={
          open.length > 0
            ? 'In the loan Account’s Currency. Blank when it replaces a Tranche: it takes over that one’s balance.'
            : 'In the loan Account’s Currency.'
        }
      />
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

interface EditTrancheFormProps {
  mortgageId: string;
  tranche: TrancheTerms & { currency: string };
}

/** The Edit drawer's Tranche form: its terms. Its loan Account and its Mortgage stay. */
export function EditTrancheForm({ mortgageId, tranche }: EditTrancheFormProps) {
  const [state, formAction, isPending] = useSaveAction(
    updateTrancheTermsAction.bind(null, mortgageId, tranche.id, tranche.currency),
    () => ({ announce: 'Tranche saved.' }),
  );
  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <TrancheTermsFields
        tranche={tranche}
        amountHint={`In ${tranche.currency}, the loan Account’s Currency.`}
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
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
        className="max-w-full"
        required
        defaultValue={accountOptions[0]?.value}
        options={accountOptions}
      />
      <SubmitButton isPending={false} tone="secondary">
        Pledge
      </SubmitButton>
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
  /** The page's Period, which the delete keeps. */
  period: PeriodPreset;
  tranche: { id: string; name: string };
}

/**
 * Deletes a Tranche entered by mistake, after a confirmation; says why when something still
 * names it.
 */
export function DeleteTrancheButton({ mortgageId, period, tranche }: DeleteTrancheButtonProps) {
  return (
    <ActionForm
      action={deleteTrancheAction.bind(null, mortgageId, tranche.id, period)}
      label={`Delete ${tranche.name}`}
      confirmMessage={`Delete the Tranche ${tranche.name}? Its loan Account and Transactions stay as they are.`}
    >
      <button type="submit" className={DANGER_BUTTON_CLASS}>
        Delete Tranche
      </button>
    </ActionForm>
  );
}
