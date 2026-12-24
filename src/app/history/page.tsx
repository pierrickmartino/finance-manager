import { GHOST_BUTTON_CLASS } from '@/components/surface';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChoiceField } from '@/components/choice-field';
import { DateInputField } from '@/components/date-field';
import { FieldError, TextField } from '@/components/form';
import { Button } from '@/components/ui/button';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { ServiceError } from '@/server/services/errors';
import {
  ACTOR_TYPES,
  DEFAULT_HISTORY_LIMIT,
  getBatchSummaries,
  HISTORY_ENTITY_TYPES,
  listHistory,
  type HistoryEntry,
  type HistoryFilter,
} from '@/server/services/history';
import { HistoryTable } from './history-table';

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

async function loadHistory(
  filter: HistoryFilter,
): Promise<{ entries: HistoryEntry[]; error: string | null }> {
  try {
    return { entries: await listHistory(await getServiceContext(), filter), error: null };
  } catch (error: unknown) {
    if (error instanceof ServiceError) return { entries: [], error: error.message };
    throw error;
  }
}

export default async function HistoryPage({ searchParams }: HistoryPageProps) {
  const filter = readFilter(await searchParams);
  const [{ entries, error }, fmt] = await Promise.all([loadHistory(filter), getFormatter()]);
  const summaries = await getBatchSummaries(await getServiceContext(), [
    ...new Set(entries.map((entry) => entry.batchId)),
  ]);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="History" />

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
        <FilterSelect
          label="Entity"
          name="entityType"
          value={filter.entityType}
          options={HISTORY_ENTITY_TYPES}
        />
        <TextField label="Entity id" name="entityId" defaultValue={filter.entityId} />
        <FilterSelect
          label="Actor"
          name="actorType"
          value={filter.actorType}
          options={ACTOR_TYPES}
        />
        {filter.actorId && <input type="hidden" name="actorId" value={filter.actorId} />}
        <TextField label="Batch" name="batchId" defaultValue={filter.batchId} />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        <Link href="/history" className={GHOST_BUTTON_CLASS}>
          Clear
        </Link>
      </form>

      {error && <FieldError message={error} />}

      {entries.length === 0 ? (
        !error && <p className="text-sm text-muted">No History entries match.</p>
      ) : (
        <div>
          <HistoryTable entries={entries} fmt={fmt} summaries={summaries} />
          {entries.length === DEFAULT_HISTORY_LIMIT && (
            <p className="mt-2 text-sm text-muted">
              Showing the newest {DEFAULT_HISTORY_LIMIT} entries. Narrow the filters to see older
              ones.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

interface FilterSelectProps {
  label: string;
  name: string;
  value: string;
  options: readonly string[];
}

function FilterSelect({ label, name, value, options }: FilterSelectProps) {
  return (
    <ChoiceField
      label={label}
      name={name}
      defaultValue={value}
      options={[
        { value: '', label: 'All' },
        ...options.map((option) => ({ value: option, label: option })),
      ]}
    />
  );
}
