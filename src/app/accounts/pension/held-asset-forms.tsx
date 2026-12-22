'use client';

import { ActionForm } from '@/components/action-form';
import { TextField } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import type { ActionResult } from '@/server/actions';
import type { Holder } from '@/server/services/pension';
import { HolderField } from './holder-field';

/** What the forms of a Pension asset and of a Life policy share. */

const NAME_MAX_LENGTH = 100;

interface HeldAssetFieldsProps {
  /** Its glossary name: "Pension asset", "Life policy". */
  item: string;
  holders: readonly Holder[];
  /** Prefills the fields for editing. */
  asset?: { name: string; holderId: string };
}

/** Its name and whose it is. */
export function HeldAssetFields({ item, holders, asset }: HeldAssetFieldsProps) {
  return (
    <>
      <TextField
        label={`${item} name`}
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
        defaultValue={asset?.name}
      />
      <HolderField holders={holders} defaultValue={asset?.holderId} />
    </>
  );
}

interface DeleteHeldAssetButtonProps {
  item: string;
  name: string;
  /** One of its values inside a sentence: "value", "surrender value". */
  noun: string;
  action: () => Promise<ActionResult>;
}

/** Deletes it with its values, once confirmed. */
export function DeleteHeldAssetButton({ item, name, noun, action }: DeleteHeldAssetButtonProps) {
  return (
    <ActionForm
      action={action}
      label={`Delete ${name}`}
      confirmMessage={`Delete ${name} and its ${noun}s? To keep its history, record a ${noun} of zero instead.`}
    >
      <button type="submit" className={`touch-target ${DANGER_BUTTON_CLASS}`}>
        Delete {item}
      </button>
    </ActionForm>
  );
}
