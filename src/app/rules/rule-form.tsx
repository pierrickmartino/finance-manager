'use client';

import { useActionState, useState, type ReactNode } from 'react';
import { FieldError, TextField } from '@/components/form';
import { INPUT_CLASS } from '@/components/surface';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { ActionResult } from '@/server/actions';
import {
  CONDITION_KIND_LABELS,
  emptyCondition,
  OPERATOR_OPTIONS,
  type ConditionDraft,
  type ConditionKind,
  type RuleDraft,
} from './rule-form-model';

interface Option {
  id: string;
  name: string;
}

export interface RuleFormOptions {
  accounts: Option[];
  payees: Option[];
  categoryGroups: { id: string; name: string; categories: Option[] }[];
  tags: Option[];
}

const KINDS = Object.keys(CONDITION_KIND_LABELS) as ConditionKind[];

function toggle(ids: readonly string[], id: string, isOn: boolean): string[] {
  return isOn ? [...ids.filter((other) => other !== id), id] : ids.filter((other) => other !== id);
}

interface CheckFieldProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
}

/** A shadcn Checkbox named by the words beside it. */
function CheckField({ checked, onCheckedChange, children }: CheckFieldProps) {
  return (
    <label className="flex items-center gap-1.5 text-sm">
      <Checkbox checked={checked} onCheckedChange={(state) => onCheckedChange(state === true)} />
      {children}
    </label>
  );
}

interface ConditionRowProps {
  index: number;
  condition: ConditionDraft;
  accounts: Option[];
  onChange: (condition: ConditionDraft) => void;
  onRemove: () => void;
}

function ConditionRow({ index, condition, accounts, onChange, onRemove }: ConditionRowProps) {
  const label = `Condition ${index + 1}`;
  const operators = OPERATOR_OPTIONS[condition.kind];
  const isBetween = condition.operator === 'between';
  const isDate = condition.kind === 'bookingDate';
  const set = (changes: Partial<ConditionDraft>) => onChange({ ...condition, ...changes });

  return (
    <li className="flex flex-wrap items-center gap-2" aria-label={label}>
      <select
        aria-label={`${label} field`}
        value={condition.kind}
        onChange={(event) => onChange(emptyCondition(event.target.value as ConditionKind))}
        className={INPUT_CLASS}
      >
        {KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {CONDITION_KIND_LABELS[kind]}
          </option>
        ))}
      </select>
      {operators && (
        <select
          aria-label={`${label} operator`}
          value={condition.operator}
          onChange={(event) => set({ operator: event.target.value })}
          className={INPUT_CLASS}
        >
          {operators.map((operator) => (
            <option key={operator.value} value={operator.value}>
              {operator.label}
            </option>
          ))}
        </select>
      )}
      {operators && (
        <Input
          aria-label={`${label} value`}
          type={isDate ? 'date' : 'text'}
          inputMode={condition.kind === 'amount' ? 'decimal' : undefined}
          value={condition.value}
          onChange={(event) => set({ value: event.target.value })}
          required
        />
      )}
      {operators && isBetween && (
        <>
          <span className="text-sm">and</span>
          <Input
            aria-label={`${label} to`}
            type={isDate ? 'date' : 'text'}
            inputMode={condition.kind === 'amount' ? 'decimal' : undefined}
            value={condition.to}
            onChange={(event) => set({ to: event.target.value })}
            required
          />
        </>
      )}
      {condition.kind === 'direction' && (
        <select
          aria-label={`${label} direction`}
          value={condition.direction}
          onChange={(event) => set({ direction: event.target.value as 'in' | 'out' })}
          className={INPUT_CLASS}
        >
          <option value="out">is money out</option>
          <option value="in">is money in</option>
        </select>
      )}
      {condition.kind === 'account' && (
        <fieldset className="flex flex-wrap gap-2 text-sm">
          <legend className="sr-only">{`${label} Accounts`}</legend>
          <span>is one of</span>
          {accounts.map((account) => (
            <CheckField
              key={account.id}
              checked={condition.accountIds.includes(account.id)}
              onCheckedChange={(isOn) =>
                set({ accountIds: toggle(condition.accountIds, account.id, isOn) })
              }
            >
              {account.name}
            </CheckField>
          ))}
        </fieldset>
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={onRemove}
        aria-label={`Remove ${label.toLowerCase()}`}
      >
        Remove
      </Button>
    </li>
  );
}

interface RuleFieldsProps {
  draft: RuleDraft;
  onDraftChange: (draft: RuleDraft) => void;
  options: RuleFormOptions;
}

/**
 * A Rule's fields, the same in the Add drawer and on the Rule's page: name, AND-ed conditions,
 * actions (spec 69-74). The whole draft submits as JSON under `rule`.
 */
export function RuleFields({ draft, onDraftChange, options }: RuleFieldsProps) {
  const set = (changes: Partial<RuleDraft>) => onDraftChange({ ...draft, ...changes });
  const setCondition = (index: number, condition: ConditionDraft) =>
    set({ conditions: draft.conditions.map((old, i) => (i === index ? condition : old)) });

  return (
    <>
      <input type="hidden" name="rule" value={JSON.stringify(draft)} />
      <TextField
        label="Name"
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        required
        maxLength={100}
        autoComplete="off"
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">When all of these match</legend>
        <ol className="flex flex-col gap-2">
          {draft.conditions.map((condition, index) => (
            <ConditionRow
              key={index}
              index={index}
              condition={condition}
              accounts={options.accounts}
              onChange={(next) => setCondition(index, next)}
              onRemove={() => set({ conditions: draft.conditions.filter((_, i) => i !== index) })}
            />
          ))}
        </ol>
        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => set({ conditions: [...draft.conditions, emptyCondition()] })}
          >
            Add condition
          </Button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Then</legend>
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Set Payee
            <select
              value={draft.payeeId}
              onChange={(event) => set({ payeeId: event.target.value })}
              className={INPUT_CLASS}
            >
              <option value="">(don’t set)</option>
              {options.payees.map((payee) => (
                <option key={payee.id} value={payee.id}>
                  {payee.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Set Category
            <select
              value={draft.categoryId}
              onChange={(event) => set({ categoryId: event.target.value })}
              className={INPUT_CLASS}
            >
              <option value="">(don’t set)</option>
              {options.categoryGroups.map((group) => (
                <optgroup key={group.id} label={group.name}>
                  {group.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        {options.tags.length > 0 && (
          <fieldset className="flex flex-wrap gap-3">
            <legend className="mb-1 text-sm">Add Tags</legend>
            {options.tags.map((tag) => (
              <CheckField
                key={tag.id}
                checked={draft.tagIds.includes(tag.id)}
                onCheckedChange={(isOn) => set({ tagIds: toggle(draft.tagIds, tag.id, isOn) })}
              >
                {tag.name}
              </CheckField>
            ))}
          </fieldset>
        )}
      </fieldset>

      <CheckField checked={draft.enabled} onCheckedChange={(enabled) => set({ enabled })}>
        Enabled
      </CheckField>
    </>
  );
}

interface EditRuleFormProps {
  initial: RuleDraft;
  options: RuleFormOptions;
  action: (
    previous: ActionResult<unknown> | null,
    formData: FormData,
  ) => Promise<ActionResult<unknown>>;
}

/** Edits a Rule on its own page, with the Add drawer's fields. */
export function EditRuleForm({ initial, options, action }: EditRuleFormProps) {
  const [draft, setDraft] = useState(initial);
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form action={formAction} aria-label="Rule" className="flex flex-col gap-5">
      <RuleFields draft={draft} onDraftChange={setDraft} options={options} />
      {state && !state.ok && <FieldError message={state.error} />}
      <div>
        <Button type="submit" disabled={isPending}>
          Save Rule
        </Button>
      </div>
    </form>
  );
}
