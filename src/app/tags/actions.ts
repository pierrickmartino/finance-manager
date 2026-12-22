'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { createTag, deleteTag, mergeTags, renameTag, type Tag } from '@/server/services/tags';
import { tagsHrefAfterForm } from './form-location';

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  const result = await runAction(fn);
  if (result.ok) {
    revalidatePath('/tags');
    revalidatePath('/transactions', 'layout');
  }
  return result;
}

/** Creates a Tag; the Add drawer then opens it (ADR-0046). */
export async function createTagAction(
  _previous: ActionResult<Tag> | null,
  formData: FormData,
): Promise<ActionResult<Tag>> {
  return run(async () => createTag(await getServiceContext(), formText(formData, 'name')));
}

export async function renameTagAction(
  id: string,
  _previous: ActionResult<unknown> | null,
  formData: FormData,
): Promise<ActionResult<unknown>> {
  return run(async () => renameTag(await getServiceContext(), id, formText(formData, 'name')));
}

/**
 * Merges a Tag into another and opens that one (the merged Tag no longer exists), keeping the
 * list's filter, order and Period.
 */
export async function mergeTagAction(
  id: string,
  _previous: ActionResult<unknown> | null,
  formData: FormData,
): Promise<ActionResult<unknown>> {
  const targetId = formText(formData, 'targetId');
  const result = await run(async () => mergeTags(await getServiceContext(), id, targetId));
  if (!result.ok) return result;
  redirect(tagsHrefAfterForm(formData, targetId));
}

/** Deletes a Tag, then opens the list without it, keeping its filter, order and Period. */
export async function deleteTagAction(
  id: string,
  _previous: ActionResult<unknown> | null,
  formData: FormData,
): Promise<ActionResult<unknown>> {
  const result = await run(async () => deleteTag(await getServiceContext(), id));
  if (!result.ok) return result;
  redirect(tagsHrefAfterForm(formData, undefined));
}
