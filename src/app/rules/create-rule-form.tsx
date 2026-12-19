'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { FieldError } from '@/components/form';
import { useUnsavedDraft } from '@/components/unsaved-changes';
import type { ActionResult } from '@/server/actions';
import type { Rule } from '@/server/services/rules';
import { createRuleAction } from './actions';
import type { RuleDraft } from './rule-form-model';
import { RuleFields, type RuleFormOptions } from './rule-form';

interface CreateRuleFormProps {
  initial: RuleDraft;
  options: RuleFormOptions;
  /** True for a Rule prefilled from a Transaction: its apply preview opens once it is created. */
  isFromTransaction: boolean;
}

/**
 * The Add drawer's Rule form: the whole Rule, conditions included. Once created, the drawer closes
 * on the new Rule, selected on the Rules page, and the page announces it; a Rule prefilled from a
 * Transaction opens its apply preview instead, so the Transactions it matches can be reclassified.
 */
export function CreateRuleForm({ initial, options, isFromTransaction }: CreateRuleFormProps) {
  const router = useRouter();
  const { finish } = useAddDrawer();
  const [draft, setDraft] = useState(initial);
  // Adding or removing a condition changes the Rule without touching a field: watch the draft.
  useUnsavedDraft('add-rule', JSON.stringify(draft), null);
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Rule> | null, formData: FormData) => {
      const result = await createRuleAction(previous, formData);
      if (!result.ok) return result;
      if (isFromTransaction) {
        // In the drawer's place: Back then leaves the preview for the Transaction, not the drawer.
        router.replace(`/rules/apply?ruleId=${encodeURIComponent(result.data.id)}`);
      } else {
        finish({ announce: `Rule ${result.data.name} added.`, params: { rule: result.data.id } });
      }
      return result;
    },
    null,
  );

  return (
    <AddDrawerForm action={formAction} isPending={isPending} label="Rule">
      <RuleFields draft={draft} onDraftChange={setDraft} options={options} />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
