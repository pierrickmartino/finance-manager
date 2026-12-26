'use client';

import { useState } from 'react';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError } from '@/components/form';
import { useUnsavedDraft } from '@/components/unsaved-changes';
import { updateRuleAction } from './actions';
import type { RuleDraft } from './rule-form-model';
import { RuleFields, type RuleFormOptions } from './rule-form';

interface EditRuleFormProps {
  ruleId: string;
  initial: RuleDraft;
  options: RuleFormOptions;
}

/** The Edit drawer's Rule form: the whole Rule, with the fields it was added with. */
export function EditRuleForm({ ruleId, initial, options }: EditRuleFormProps) {
  const [draft, setDraft] = useState(initial);
  // Adding or removing a condition changes the Rule without touching a field: watch the draft.
  useUnsavedDraft('edit-rule', JSON.stringify(draft), null);
  const [state, formAction, isPending] = useSaveAction(
    updateRuleAction.bind(null, ruleId),
    (rule) => ({ announce: `Rule ${rule.name} saved.` }),
  );

  return (
    <EditDrawerForm action={formAction} isPending={isPending} label="Rule">
      <RuleFields draft={draft} onDraftChange={setDraft} options={options} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}
