import type { ReactElement } from 'react';
import { ActionForm } from '@/components/action-form';
import { Menu } from '@/components/menu';
import { GHOST_BUTTON_CLASS } from '@/components/surface';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { deleteTagAction, mergeTagAction, renameTagAction } from './actions';
import { LocationFields } from './form-location';

interface TagMenuProps {
  tag: Tag;
  /** Every Tag, to merge into. */
  tags: Tag[];
  /** The page as it stands, which a merge or delete keeps. */
  location: TagsPageLocation;
}

/** Rename, merge and delete, behind one menu. */
export function TagMenu({ tag, tags, location }: TagMenuProps): ReactElement {
  const others = tags.filter((other) => other.id !== tag.id);
  return (
    <Menu trigger="Edit Tag" triggerClassName={GHOST_BUTTON_CLASS}>
      <RenameForm tag={tag} />
      {others.length > 0 && <MergeForm tag={tag} others={others} location={location} />}
      <div className="border-t border-rule pt-3">
        <DeleteForm tag={tag} location={location} />
      </div>
    </Menu>
  );
}

function RenameForm({ tag: { id, name } }: Pick<TagMenuProps, 'tag'>) {
  return (
    <ActionForm action={renameTagAction.bind(null, id)} label={`Rename ${name}`}>
      <Input
        name="name"
        aria-label={`Name of ${name}`}
        defaultValue={name}
        required
        maxLength={100}
        autoComplete="off"
        className="min-w-0 flex-1"
      />
      <Button type="submit" variant="ghost">
        Rename
      </Button>
    </ActionForm>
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
      <Button type="submit" variant="ghost">
        Merge
      </Button>
    </ActionForm>
  );
}

function DeleteForm({ tag, location }: Pick<TagMenuProps, 'tag' | 'location'>) {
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
      <Button type="submit" variant="destructive">
        Delete Tag
      </Button>
    </ActionForm>
  );
}
