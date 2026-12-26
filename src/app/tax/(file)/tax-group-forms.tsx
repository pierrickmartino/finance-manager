'use client';

import { useId, useState, type ReactElement } from 'react';
import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { Icon } from '@/components/app-shell/icon';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { ICON_BUTTON_CLASS } from '@/components/surface';
import type { TaxGroup } from '@/server/services/tax';
import { createTaxGroupAction, deleteTaxGroupAction, renameTaxGroupAction } from '../actions';

const NAME_MAX_LENGTH = 100;

/** The Add drawer's Tax group form: its name. */
export function CreateTaxGroupForm() {
  const [state, formAction, isPending] = useCreateAction(createTaxGroupAction, (taxGroup) => ({
    announce: `Tax group ${taxGroup.name} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Tax group name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface TaxGroupProps {
  taxGroup: TaxGroup;
}

/** A Tax group's Edit and Delete icon buttons, and under them its name to edit once opened. */
export function TaxGroupActions({ taxGroup }: TaxGroupProps): ReactElement {
  const [isEditing, setIsEditing] = useState(false);
  const formId = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="-ml-1.5 flex items-start gap-1 pointer-coarse:gap-4">
        <button
          type="button"
          aria-label={`Edit ${taxGroup.name}`}
          aria-expanded={isEditing}
          aria-controls={isEditing ? formId : undefined}
          title="Edit"
          onClick={() => setIsEditing((wasEditing) => !wasEditing)}
          className={`${ICON_BUTTON_CLASS.quiet} aria-expanded:bg-sunken`}
        >
          <Icon name="pencil" />
        </button>
        <DeleteTaxGroupButton taxGroup={taxGroup} />
      </div>
      {isEditing && (
        <div id={formId}>
          <RenameTaxGroupForm taxGroup={taxGroup} />
        </div>
      )}
    </div>
  );
}

function RenameTaxGroupForm({ taxGroup }: TaxGroupProps) {
  return (
    <ActionForm
      action={renameTaxGroupAction.bind(null, taxGroup.id)}
      label={`Rename ${taxGroup.name}`}
      successMessage="Renamed."
    >
      <TextField
        label="Name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
        defaultValue={taxGroup.name}
      />
      <SubmitButton isPending={false} tone="secondary">
        Rename
      </SubmitButton>
    </ActionForm>
  );
}

/** Deletes the Tax group, once confirmed: its Categories only lose their mark. */
function DeleteTaxGroupButton({ taxGroup }: TaxGroupProps) {
  return (
    <ActionForm
      action={deleteTaxGroupAction.bind(null, taxGroup.id)}
      label={`Delete ${taxGroup.name}`}
      confirmMessage={`Delete the Tax group ${taxGroup.name}? Its Categories stay, with no Tax group.`}
    >
      <button
        type="submit"
        aria-label={`Delete ${taxGroup.name}`}
        title="Delete"
        className={ICON_BUTTON_CLASS.danger}
      >
        <Icon name="trash" />
      </button>
    </ActionForm>
  );
}
