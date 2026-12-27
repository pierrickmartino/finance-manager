import type { ReactElement } from 'react';
import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/app-shell/icon';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { Menu } from '@/components/menu';
import { DANGER_BUTTON_CLASS, GHOST_BUTTON_CLASS } from '@/components/surface';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { TagsPageLocation } from '@/lib/tags/location';
import { transactionCountLabel } from '@/lib/text';
import type { Tag } from '@/server/services/tags';
import { deleteTagAction, mergeTagAction } from './actions';
import { LocationFields } from './form-location';
import { EditTagForm } from './tag-forms';

interface TagEditsProps {
  tag: Tag;
  /** Every Tag, to merge into. */
  tags: Tag[];
  /** The page as it stands, which a merge or delete keeps. */
  location: TagsPageLocation;
}

/**
 * A Tag's edits: Edit Tag, opening the Edit drawer (ADR-0058) with its name and Delete, and Merge, in
 * a menu, while there is another Tag.
 */
export function TagEdits({ tag, tags, location }: TagEditsProps): ReactElement {
  const { id, name } = tag;
  const others = tags.filter((other) => other.id !== id);
  return (
    <div className="flex items-center gap-1">
      <EditButton kind="tag">Edit Tag</EditButton>
      {others.length > 0 && (
        <Menu
          trigger={
            <>
              Merge
              <Icon name="chevronDown" />
            </>
          }
          triggerClassName={GHOST_BUTTON_CLASS}
        >
          <MergeForm tag={tag} others={others} location={location} />
        </Menu>
      )}
      <EditDrawer
        kind="tag"
        title="Edit Tag"
        deletion={<DeleteForm tag={tag} location={location} />}
      >
        <EditTagForm id={id} name={name} />
      </EditDrawer>
    </div>
  );
}

interface MergeFormProps {
  tag: Tag;
  /** The Tags it can be merged into. */
  others: Tag[];
  location: TagsPageLocation;
}

function MergeForm({ tag: { id, name }, others, location }: MergeFormProps) {
  return (
    <ActionForm
      action={mergeTagAction.bind(null, id)}
      label={`Merge ${name}`}
      confirmMessage={`Give every Transaction of "${name}" the chosen Tag instead, and delete "${name}"?`}
    >
      <LocationFields location={location} omit={['tag']} />
      <Select name="targetId" required>
        <SelectTrigger aria-label={`Merge ${name} into`} className="min-w-0 flex-1">
          <SelectValue placeholder="Merge into…" />
        </SelectTrigger>
        <SelectContent>
          {others.map((other) => (
            <SelectItem key={other.id} value={other.id}>
              {other.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button type="submit" variant="ghost" className="pointer-coarse:min-h-11">
        Merge
      </Button>
    </ActionForm>
  );
}

function DeleteForm({ tag, location }: Pick<TagEditsProps, 'tag' | 'location'>) {
  const { id, name, transactionCount } = tag;
  return (
    <ActionForm
      action={deleteTagAction.bind(null, id)}
      label={`Delete ${name}`}
      confirmMessage={
        transactionCount === 0
          ? `Delete "${name}"?`
          : `Delete "${name}"? It is removed from ${transactionCountLabel(transactionCount)}.`
      }
    >
      <LocationFields location={location} omit={['tag']} />
      <button type="submit" className={DANGER_BUTTON_CLASS}>
        Delete Tag
      </button>
    </ActionForm>
  );
}
