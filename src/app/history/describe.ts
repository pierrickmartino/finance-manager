import { describeActions, describeCondition, type RuleNames } from '@/app/rules/describe';
import { ACCOUNT_KIND_LABELS, IMPORT_FORMAT_LABELS } from '@/lib/accounts/kinds';
import { manageSectionHref } from '@/lib/accounts/links';
import { CATEGORY_GROUP_TYPE_LABELS } from '@/lib/categories';
import { NUMBER_FORMATS, type Formatter } from '@/lib/format';
import { formatBasisPoints } from '@/lib/mortgages/basis-points';
import { mortgagePath } from '@/lib/mortgages/links';
import { RATE_TYPE_LABELS } from '@/lib/mortgages/rate-types';
import { lifePolicyPath, PENSION_PATH, pensionAssetPath } from '@/lib/pension/links';
import { PENSION_ASSET_TYPE_LABELS } from '@/lib/pension/types';
import { realEstatePath } from '@/lib/real-estate/links';
import { TAX_PATH } from '@/lib/tax/links';
import type { HistoryEntry, JsonValue } from '@/server/services/history';
import {
  historyItemKey,
  REFERENCE_FIELDS,
  type HistoryItem,
  type HistoryItems,
  type HistoryItemType,
} from '@/server/services/history/items';
import type { RuleActions, RuleCondition } from '@/server/services/rules';
import { fieldLabel } from './labels';

const NOTHING = '—';
const UNKNOWN = '(unknown)';

type JsonObject = { [key: string]: JsonValue };
type Reader = (value: JsonValue, context: ValueContext) => string;

/** What reading an entry's values takes: the item it is about, and every item it names. */
interface ValueContext {
  entry: Pick<HistoryEntry, 'entityType' | 'entityId' | 'field'>;
  items: HistoryItems;
  fmt: Formatter;
}

export const itemOf = (
  items: HistoryItems,
  type: HistoryItemType,
  id: string,
): HistoryItem | undefined => items[historyItemKey(type, id)];

/** An item's name with the day that tells it from its siblings: "UBS private · 31.12.2025". */
export function itemName(item: HistoryItem | undefined, fmt: Formatter): string | null {
  if (!item?.name) return null;
  return item.date ? `${item.name} · ${fmt.date(item.date)}` : item.name;
}

function referenceName(type: HistoryItemType, id: string, { items, fmt }: ValueContext): string {
  return itemName(itemOf(items, type, id), fmt) ?? UNKNOWN;
}

const objectsOf = (value: JsonValue): JsonObject[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is JsonObject =>
          typeof item === 'object' && item !== null && !Array.isArray(item),
      )
    : [];

const listOf = (parts: readonly string[], separator = ', '): string =>
  parts.length === 0 ? 'None' : parts.join(separator);

/** Reads a coded value by its label; one no longer in use stays as it was recorded. */
const labelled =
  (labels: Readonly<Record<string, string>>): Reader =>
  (value) =>
    labels[String(value)] ?? String(value);

const amount: Reader = (value, { entry, items, fmt }) =>
  typeof value === 'number'
    ? fmt.amount(value, {
        currency: itemOf(items, entry.entityType, entry.entityId)?.currency ?? undefined,
      })
    : NOTHING;

/** A Rule's lists of names, looked up among the items the entries name. */
function ruleNames({ items }: ValueContext): RuleNames {
  const namesOf = (type: HistoryItemType): Map<string, string> => {
    const prefix = historyItemKey(type, '');
    return new Map(
      Object.entries(items).flatMap(([key, { name }]) =>
        key.startsWith(prefix) && name ? [[key.slice(prefix.length), name]] : [],
      ),
    );
  };
  return {
    accounts: namesOf('account'),
    payees: namesOf('payee'),
    categories: namesOf('category'),
    categoryParts: new Map(),
    tags: namesOf('tag'),
  };
}

/** A Split line: its amount, then what it is classified as. */
function splitLine(line: JsonObject, context: ValueContext): string {
  const { amountMinor = null, category, transferId, payee, tranche, tags, note } = line;
  const parts = [
    category ?? (transferId ? 'Transfer' : 'Unclassified'),
    payee,
    tranche,
    ...(Array.isArray(tags) ? tags.map((tag) => `#${String(tag)}`) : []),
    note,
  ].filter(Boolean);
  return `${amount(amountMinor, context)} ${parts.join(' · ')}`;
}

function bundledDetail(detail: JsonObject, context: ValueContext): string {
  const { amountMinor = null, counterpartyName, counterpartyIban, paymentReference } = detail;
  const who = counterpartyName ?? counterpartyIban ?? paymentReference;
  return [amount(amountMinor, context), who].filter(Boolean).join(' ');
}

const count =
  (one: string, many: string): Reader =>
  (value) => {
    const { length } = Array.isArray(value) ? value : [];
    return `${length} ${length === 1 ? one : many}`;
  };

/** The fields whose value needs more than its kind to be read. */
const FIELD_READERS: Readonly<Record<string, Reader>> = {
  actions: (value, context) =>
    listOf(
      describeActions(value as unknown as RuleActions, ruleNames(context)).map(
        ({ label }) => label,
      ),
    ),
  average: (value, { fmt }) => fmt.exactRate(String(value)),
  bundledDetails: (value, context) =>
    listOf(
      objectsOf(value).map((detail) => bundledDetail(detail, context)),
      '; ',
    ),
  charges: count('Transaction', 'Transactions'),
  conditions: (value, context) =>
    listOf(
      objectsOf(value).map((condition) =>
        describeCondition(condition as unknown as RuleCondition, ruleNames(context), context.fmt),
      ),
      '; ',
    ),
  importFormat: labelled(IMPORT_FORMAT_LABELS),
  kind: labelled(ACCOUNT_KIND_LABELS),
  lockedFields: (value) =>
    listOf(Array.isArray(value) ? value.map((field) => fieldLabel(String(field))) : []),
  numberFormat: (value) =>
    NUMBER_FORMATS[value as keyof typeof NUMBER_FORMATS]?.example ?? String(value),
  rateBasisPoints: (value, { fmt }) => formatBasisPoints(Number(value), fmt.settings.numberFormat),
  rateType: labelled(RATE_TYPE_LABELS),
  reconciliationStatus: labelled({ ok: 'Reconciled', mismatch: 'Mismatch' }),
  sides: (value, context) =>
    objectsOf(value)
      .map(({ kind, id }) =>
        referenceName(kind === 'splitLine' ? 'split_line' : 'transaction', String(id), context),
      )
      .join(' and '),
  // Stored from 0; said from 1.
  sort: (value) => String(Number(value) + 1),
  split: (value, context) =>
    listOf(
      objectsOf(value).map((line) => splitLine(line, context)),
      '; ',
    ),
  transferId: () => 'Linked',
  type: labelled({ ...CATEGORY_GROUP_TYPE_LABELS, ...PENSION_ASSET_TYPE_LABELS }),
  yearEnd: (value, { fmt }) => fmt.exactRate(String(value)),
};

const DATE_FIELD = /^(date|statement(From|To))$|Date$/;

/** A recorded value as the app says it elsewhere: names, formatted dates and amounts, no code. */
export function describeValue(value: JsonValue, context: ValueContext): string {
  const { field } = context.entry;
  if (value === null || value === '') return NOTHING;
  const reference = REFERENCE_FIELDS[field];
  if (reference) return referenceName(reference, String(value), context);
  const read = FIELD_READERS[field];
  if (read) return read(value, context);
  if (field.endsWith('Minor')) return amount(value, context);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && DATE_FIELD.test(field)) return context.fmt.date(value);
  if (typeof value === 'string' && field.endsWith('At')) {
    return context.fmt.dateTime(new Date(value));
  }
  if (Array.isArray(value)) return listOf(value.map(String));
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Whether a value holds nothing: none, or an empty list. */
const isEmpty = (value: JsonValue): boolean =>
  value === null || value === false || (Array.isArray(value) && value.length === 0);

/**
 * Whether an entry tells a reader something: not the app's own key for spotting duplicates, nor a
 * field that began, or ended, with nothing in it.
 */
export function isTelling({ field, before, after }: HistoryEntry): boolean {
  return field !== 'fingerprint' && !(isEmpty(before) && isEmpty(after));
}

/** Where an item opens: its page, or its list with it open; null when it has none, or is deleted. */
export function historyItemHref(
  type: HistoryItemType,
  id: string,
  item: HistoryItem | undefined,
): string | null {
  if (item?.isDeleted) return null;
  const parentId = item?.parentId;
  switch (type) {
    case 'account':
      return `/accounts/${id}`;
    case 'bank':
      return `/banks?bank=${id}`;
    case 'category':
      return parentId ? `/categories?group=${parentId}&category=${id}` : null;
    case 'category_group':
      return `/categories?group=${id}`;
    case 'payee':
      return `/payees?payee=${id}`;
    case 'tag':
      return `/tags?tag=${id}`;
    case 'rule':
      return `/rules?rule=${id}`;
    case 'transaction':
      return `/transactions/${id}`;
    case 'import':
      return parentId ? `/accounts/${parentId}/imports/${id}` : null;
    case 'balance_snapshot':
      return parentId ? manageSectionHref(parentId, 'balance-snapshots') : null;
    case 'mortgage':
      return mortgagePath(id);
    case 'tranche':
    case 'pledge':
      return parentId ? mortgagePath(parentId) : null;
    case 'real_estate':
      return realEstatePath(id);
    case 'valuation':
      return parentId ? realEstatePath(parentId) : null;
    case 'holder':
      return PENSION_PATH;
    case 'pension_asset':
      return pensionAssetPath(id);
    case 'pension_asset_value':
      return parentId ? pensionAssetPath(parentId) : null;
    case 'life_policy':
      return lifePolicyPath(id);
    case 'life_policy_value':
      return parentId ? lifePolicyPath(parentId) : null;
    case 'tax_group':
    case 'tax_fx_rate':
      return TAX_PATH;
    default:
      return null;
  }
}
