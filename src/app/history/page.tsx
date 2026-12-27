import { Pagination } from '@/components/pagination';
import { GHOST_BUTTON_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChoiceField } from '@/components/choice-field';
import { DateInputField } from '@/components/date-field';
import { FieldError } from '@/components/form';
import { Button } from '@/components/ui/button';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { ServiceError } from '@/server/services/errors';
import {
  describeBatches,
  listHistoryPage,
  type BatchDescription,
  type HistoryEntityType,
  type HistoryEntry,
  type HistoryFilter,
  type HistoryPage as FoundPage,
} from '@/server/services/history';
import { loadHistoryItems, type HistoryItems } from '@/server/services/history/items';
import type { Formatter } from '@/lib/format';
import { itemName, itemOf } from './describe';
import { batchLabel, historyHref, HistoryTable } from './history-table';
import { ACTOR_LABELS, ENTITY_LABELS } from './labels';

export const metadata: Metadata = { title: 'History · Finance Manager' };

const FILTER_FIELDS = [
  'from',
  'to',
  'entityType',
  'entityId',
  'actorType',
  'actorId',
  'batchId',
] as const;
type FilterValues = Record<(typeof FILTER_FIELDS)[number], string>;

interface HistoryPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readFilter(params: Record<string, string | string[] | undefined>): FilterValues {
  const entries = FILTER_FIELDS.map((field) => {
    const value = params[field];
    return [field, typeof value === 'string' ? value : ''] as const;
  });
  return Object.fromEntries(entries) as FilterValues;
}

/** The page asked for (`?page=`); the first when missing or no number. */
function readPage(params: Record<string, string | string[] | undefined>): number {
  const page = Number(params.page);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

async function loadPage(
  filter: HistoryFilter,
  page: number,
): Promise<{ found: FoundPage | null; error: string | null }> {
  try {
    return { found: await listHistoryPage(await getServiceContext(), filter, page), error: null };
  } catch (error: unknown) {
    if (error instanceof ServiceError) return { found: null, error: error.message };
    throw error;
  }
}

/** Names the items the page's entries are about or refer to, and says what each Batch did. */
async function loadNames(entries: readonly HistoryEntry[]) {
  const ctx = await getServiceContext();
  const [items, batches] = await Promise.all([
    loadHistoryItems(ctx, entries),
    describeBatches(ctx, [...new Set(entries.map((entry) => entry.batchId))]),
  ]);
  return { items, batches };
}

/**
 * History, newest first, 50 entries a page (`?page=`): each names the item it changed, the field, and
 * its value before and after, in the words and formats of the rest of the app. A link narrows it to
 * one item (`?entityId=`) or one Batch (`?batchId=`), said above the table with its technical id.
 */
export default async function HistoryPage({ searchParams }: HistoryPageProps) {
  const params = await searchParams;
  const filter = readFilter(params);
  const [{ found, error }, fmt] = await Promise.all([
    loadPage(filter, readPage(params)),
    getFormatter(),
  ]);
  const entries = found?.entries ?? [];
  const { items, batches } = await loadNames(entries);
  const total = found?.total ?? 0;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="History"
        context={
          found && (
            <p>
              {total} {total === 1 ? 'change' : 'changes'}
            </p>
          )
        }
      />

      {/* Keyed on the filter so the fields follow client-side navigation between filters. */}
      <form
        key={JSON.stringify(filter)}
        method="get"
        action="/history"
        aria-label="Filter History"
        className="flex flex-wrap items-end gap-3"
      >
        <DateInputField label="From" name="from" defaultValue={filter.from} />
        <DateInputField label="To" name="to" defaultValue={filter.to} />
        {filter.entityId ? (
          <HiddenFields filter={filter} names={['entityType', 'entityId']} />
        ) : (
          <FilterSelect
            label="Item"
            name="entityType"
            value={filter.entityType}
            labels={ENTITY_LABELS}
          />
        )}
        <FilterSelect
          label="Made by"
          name="actorType"
          value={filter.actorType}
          labels={ACTOR_LABELS}
        />
        <HiddenFields filter={filter} names={['actorId', 'batchId']} />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        <Link href="/history" className={`${GHOST_BUTTON_CLASS} pointer-coarse:min-h-11`}>
          Clear
        </Link>
      </form>

      {error && <FieldError message={error} />}

      <div className="flex flex-col gap-3">
        <NarrowedTo
          filter={filter}
          item={filter.entityId ? narrowedItemName(filter, items, fmt) : null}
          batch={batches[filter.batchId]}
        />
        {entries.length === 0 ? (
          !error && <p className="text-sm text-muted">No History entries match.</p>
        ) : (
          <HistoryTable entries={entries} items={items} batches={batches} fmt={fmt} />
        )}
        {found && (
          <Pagination
            page={found.page}
            pageCount={found.pageCount}
            hrefOf={(page) => historyHref({ ...filter, page: page > 1 ? String(page) : '' })}
          />
        )}
      </div>
    </section>
  );
}

/** Filters set by a link, kept as the form is sent. */
function HiddenFields({
  filter,
  names,
}: {
  filter: FilterValues;
  names: readonly (keyof FilterValues)[];
}) {
  return names.map(
    (name) => filter[name] && <input key={name} type="hidden" name={name} value={filter[name]} />,
  );
}

/** "Account UBS private", or its kind alone when nothing names it. */
function narrowedItemName(filter: FilterValues, items: HistoryItems, fmt: Formatter): string {
  const type = filter.entityType as HistoryEntityType;
  const kind = ENTITY_LABELS[type] ?? 'One item';
  const name = itemName(itemOf(items, type, filter.entityId), fmt);
  return name ? `${kind} ${name}` : kind;
}

interface NarrowedToProps {
  filter: FilterValues;
  /** The one item shown; null when not narrowed to one. */
  item: string | null;
  batch: BatchDescription | undefined;
}

/** What a link narrowed the page to, with its technical id, and the way back to the rest. */
function NarrowedTo({ filter, item, batch }: NarrowedToProps) {
  const lines = [
    ...(item
      ? [{ name: item, id: filter.entityId, without: { entityType: '', entityId: '' } }]
      : []),
    ...(filter.batchId
      ? [{ name: `Batch: ${batchLabel(batch)}`, id: filter.batchId, without: { batchId: '' } }]
      : []),
  ];
  return lines.map(({ name, id, without }) => (
    <p key={id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span>
        Only <span className="font-medium">{name}</span>
      </span>
      <Link href={historyHref({ ...filter, ...without })} className={TEXT_LINK_CLASS}>
        Show the rest
      </Link>
      <span className="font-mono text-xs break-all text-muted">{id}</span>
    </p>
  ));
}

interface FilterSelectProps {
  label: string;
  name: string;
  value: string;
  /** Each choice's label, by its value. */
  labels: Readonly<Record<string, string>>;
}

function FilterSelect({ label, name, value, labels }: FilterSelectProps) {
  return (
    <ChoiceField
      label={label}
      name={name}
      defaultValue={value}
      options={[
        { value: '', label: 'All' },
        ...Object.entries(labels).map(([option, text]) => ({ value: option, label: text })),
      ]}
    />
  );
}
