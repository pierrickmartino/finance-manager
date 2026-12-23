import { normalizeText } from '@/lib/text';
import type { Tag } from '@/server/services/tags';

/**
 * The Tags whose name contains the query (ignoring case, accents and repeated spaces); all of
 * them for a blank one.
 */
export function filterTags(tags: Tag[], query: string): Tag[] {
  const needle = normalizeText(query);
  return needle ? tags.filter((tag) => normalizeText(tag.name).includes(needle)) : tags;
}

/** The open Tag: the one the URL names. None is open at first. */
export function selectTag(tags: Tag[], tagId: string | undefined): Tag | undefined {
  return tags.find((tag) => tag.id === tagId);
}

/** The Tags with a lane: those the filter keeps, and the open one, even when the filter hides it. */
export function shownTags(tags: Tag[], query: string, openId: string | undefined): Tag[] {
  const kept = new Set(filterTags(tags, query));
  return tags.filter((tag) => kept.has(tag) || tag.id === openId);
}
