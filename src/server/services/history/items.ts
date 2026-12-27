import { BASE_CURRENCY } from '@/lib/currency';
import { nameOfTransaction } from '@/lib/transactions/bank-name';
import type { ServiceContext } from '../context';
import { TRANCHE_NAME } from '../mortgages/tranches';
import type { HistoryEntry } from '.';
import type { HistoryEntityType, JsonValue } from './recorder';

/** What a History entry's ids stand for: the item's name, and what helps to read its values. */
export interface HistoryItem {
  /** Null when neither the item nor its History says one. */
  name: string | null;
  /** The day that tells it from its siblings: a Balance snapshot's, a Valuation's. */
  date: string | null;
  /** The Currency its amounts are in; null when it has none. */
  currency: string | null;
  /** What it belongs to, for its link: a Category's group, an Import's Account. */
  parentId: string | null;
  isDeleted: boolean;
}

/** A kind of item an entry can name: History's own, and a Transfer's Split line. */
export type HistoryItemType = HistoryEntityType | 'split_line';

/** The items a page of entries names, by `historyItemKey`. */
export type HistoryItems = Readonly<Record<string, HistoryItem>>;

export const historyItemKey = (type: HistoryItemType, id: string): string => `${type}:${id}`;

interface ItemRef {
  type: HistoryItemType;
  id: string;
}

/** The recorded fields holding another item's id, and that item's type. */
export const REFERENCE_FIELDS: Readonly<Record<string, HistoryEntityType>> = {
  accountId: 'account',
  bankId: 'bank',
  groupId: 'category_group',
  holderId: 'holder',
  importId: 'import',
  lifePolicyId: 'life_policy',
  mortgageId: 'mortgage',
  pensionAssetId: 'pension_asset',
  realEstateId: 'real_estate',
  replacesTrancheId: 'tranche',
  taxGroupId: 'tax_group',
};

type LiveRow = { id: string; name: string } & Partial<Omit<HistoryItem, 'name' | 'isDeleted'>>;

const named = (table: string): string => `SELECT id, name FROM ${table} WHERE id = ANY($1::uuid[])`;

const datedValue = (table: string, asset: string): string =>
  `SELECT v.id, x.name, v.date, '${BASE_CURRENCY}' AS currency, x.id AS "parentId"
   FROM ${table} v JOIN ${asset} x ON x.id = v.${asset}_id WHERE v.id = ANY($1::uuid[])`;

/** How each type of item is named while it exists; a type left out has no name of its own. */
const LIVE_ITEMS: Partial<Record<HistoryEntityType, string>> = {
  bank: named('bank'),
  account: 'SELECT id, name, currency FROM account WHERE id = ANY($1::uuid[])',
  import: `SELECT i.id, i.file_name AS name, a.currency, a.id AS "parentId"
           FROM import i JOIN account a ON a.id = i.account_id WHERE i.id = ANY($1::uuid[])`,
  balance_snapshot: `SELECT s.id, a.name, s.date, a.currency, a.id AS "parentId"
           FROM balance_snapshot s JOIN account a ON a.id = s.account_id
           WHERE s.id = ANY($1::uuid[])`,
  category_group: named('category_group'),
  category: `SELECT c.id, g.name || ' › ' || c.name AS name, g.id AS "parentId"
           FROM category c JOIN category_group g ON g.id = c.group_id
           WHERE c.id = ANY($1::uuid[])`,
  payee: named('payee'),
  tag: named('tag'),
  rule: named('rule'),
  mortgage: named('mortgage'),
  tranche: `SELECT tr.id, ${TRANCHE_NAME} AS name, a.currency, tr.mortgage_id AS "parentId"
           FROM tranche tr JOIN account a ON a.id = tr.account_id WHERE tr.id = ANY($1::uuid[])`,
  real_estate: named('real_estate'),
  valuation: datedValue('valuation', 'real_estate'),
  holder: named('holder'),
  pension_asset: named('pension_asset'),
  pension_asset_value: datedValue('pension_asset_value', 'pension_asset'),
  life_policy: named('life_policy'),
  life_policy_value: datedValue('life_policy_value', 'life_policy'),
  tax_group: named('tax_group'),
  tax_fx_rate: `SELECT id, currency || ' ' || tax_year AS name FROM tax_fx_rate
           WHERE id = ANY($1::uuid[])`,
  // A pledge goes by its 3a Account, whose id it is recorded under, released or not.
  pledge: `SELECT a.id, a.name, p.mortgage_id AS "parentId"
           FROM account a LEFT JOIN pledge p ON p.account_id = a.id
           WHERE a.id = ANY($1::uuid[])`,
};

/** The types whose name is that of the item they belong to, and the field naming it. */
const NAMED_BY_PARENT: Partial<Record<HistoryEntityType, string>> = {
  balance_snapshot: 'accountId',
  tranche: 'accountId',
  valuation: 'realEstateId',
  pension_asset_value: 'pensionAssetId',
  life_policy_value: 'lifePolicyId',
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const EMPTY: HistoryItem = {
  name: null,
  date: null,
  currency: null,
  parentId: null,
  isDeleted: false,
};

type JsonObject = { [key: string]: JsonValue };
const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const objectsOf = (value: JsonValue): JsonObject[] =>
  Array.isArray(value) ? value.filter(isObject) : [];
const textOf = (value: JsonValue | undefined): string | null =>
  typeof value === 'string' ? value : null;
const textsOf = (value: JsonValue | undefined): string[] =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];

const refs = (type: HistoryItemType, ids: readonly (string | null)[]): ItemRef[] =>
  ids.flatMap((id) => (id === null ? [] : [{ type, id }]));

/** The items a recorded value names: by an id, in a Rule's conditions and actions, or as a side. */
function refsIn(field: string, value: JsonValue): ItemRef[] {
  const type = REFERENCE_FIELDS[field];
  if (type) return refs(type, [textOf(value)]);
  if (field === 'conditions') {
    return objectsOf(value).flatMap((condition) => refs('account', textsOf(condition.accountIds)));
  }
  if (field === 'actions' && isObject(value)) {
    return [
      ...refs('payee', [textOf(value.payeeId)]),
      ...refs('category', [textOf(value.categoryId)]),
      ...refs('tag', textsOf(value.tagIds)),
    ];
  }
  if (field === 'sides') {
    return objectsOf(value).flatMap((side) =>
      refs(side.kind === 'splitLine' ? 'split_line' : 'transaction', [textOf(side.id)]),
    );
  }
  return [];
}

function refsOf(entry: HistoryEntry): ItemRef[] {
  const { actorType, actorId } = entry;
  return [
    { type: entry.entityType, id: entry.entityId },
    ...(actorType === 'rule' || actorType === 'import' ? refs(actorType, [actorId]) : []),
    ...refsIn(entry.field, entry.before),
    ...refsIn(entry.field, entry.after),
  ];
}

/** The ids asked for, once each, by type. */
function idsByType(wanted: readonly ItemRef[]): Map<HistoryItemType, string[]> {
  const byType = Map.groupBy(
    wanted.filter(({ id }) => UUID.test(id)),
    ({ type }) => type,
  );
  return new Map([...byType].map(([type, list]) => [type, [...new Set(list.map(({ id }) => id))]]));
}

/** A Transaction, or a Split line by its Transaction, goes by the name the app's lists give it. */
async function readTransactions(
  { db }: ServiceContext,
  type: 'transaction' | 'split_line',
  ids: readonly string[],
): Promise<LiveRow[]> {
  const [id, from] =
    type === 'transaction'
      ? ['t.id', '"transaction" t']
      : ['s.id', 'split_line s JOIN "transaction" t ON t.id = s.transaction_id'];
  const { rows } = await db.query<{
    id: string;
    transactionId: string;
    currency: string;
    payeeName: string | null;
    counterpartyName: string | null;
    rawDescription: string;
    isManual: boolean;
  }>(
    `SELECT ${id}, t.id AS "transactionId", t.currency, p.name AS "payeeName",
            t.counterparty_name AS "counterpartyName", t.raw_description AS "rawDescription",
            t.is_manual AS "isManual"
     FROM ${from} LEFT JOIN payee p ON p.id = t.payee_id
     WHERE ${id} = ANY($1::uuid[])`,
    [ids],
  );
  return rows.map((row) => ({
    id: row.id,
    name: nameOfTransaction(row),
    currency: row.currency,
    parentId: row.transactionId,
  }));
}

async function readLive(
  ctx: ServiceContext,
  type: HistoryItemType,
  ids: readonly string[],
): Promise<LiveRow[]> {
  if (type === 'transaction' || type === 'split_line') return readTransactions(ctx, type, ids);
  const sql = LIVE_ITEMS[type];
  return sql ? (await ctx.db.query<LiveRow>(sql, [ids])).rows : [];
}

/**
 * The fields the last change of each item recorded: all it held, for a deleted one, since a deletion
 * records every field going to nothing.
 */
async function readLastRecorded(
  { db }: ServiceContext,
  type: HistoryItemType,
  ids: readonly string[],
): Promise<Map<string, JsonObject>> {
  const { rows } = await db.query<{ id: string; fields: JsonObject }>(
    `SELECT e.entity_id AS id, jsonb_object_agg(e.field, COALESCE(e.before, e.after) ORDER BY e.seq)
              AS fields
     FROM (
       SELECT DISTINCT ON (entity_id) entity_id, batch_id FROM history_entry
       WHERE entity_type = $1 AND entity_id = ANY($2::text[])
       ORDER BY entity_id, seq DESC
     ) last
     JOIN history_entry e
       ON e.entity_type = $1 AND e.entity_id = last.entity_id AND e.batch_id = last.batch_id
     GROUP BY e.entity_id`,
    [type, ids],
  );
  return new Map(rows.map(({ id, fields }) => [id, fields]));
}

/** A name from the fields an item last held. */
function recordedName(type: HistoryItemType, fields: JsonObject): string | null {
  switch (type) {
    case 'transaction': {
      const rawDescription = textOf(fields.rawDescription);
      if (rawDescription === null) return null;
      return nameOfTransaction({
        rawDescription,
        payeeName: textOf(fields.payee),
        counterpartyName: textOf(fields.counterpartyName),
        isManual: fields.isManual === true,
      });
    }
    case 'tax_fx_rate':
      return [fields.currency, fields.taxYear].filter(Boolean).join(' ') || null;
    case 'recurring_payment_dismissal':
      return textOf(fields.payee);
    case 'import':
      return textOf(fields.fileName);
    default:
      return textOf(fields.name);
  }
}

/** Types History records with nothing left behind to look for: never said to be deleted. */
const NEVER_DELETED: ReadonlySet<HistoryItemType> = new Set([
  'settings',
  'transfer',
  'split_line',
  'pledge',
  'recurring_payment_dismissal',
]);

function recordedItem(type: HistoryItemType, fields: JsonObject | undefined): HistoryItem {
  const isDeleted = !NEVER_DELETED.has(type);
  if (!fields) return { ...EMPTY, isDeleted };
  const parentField = NAMED_BY_PARENT[type as HistoryEntityType];
  return {
    name: recordedName(type, fields),
    date: parentField ? textOf(fields.date ?? fields.startDate) : null,
    currency: textOf(fields.currency),
    parentId: parentField ? textOf(fields[parentField]) : null,
    isDeleted,
  };
}

async function loadItems(
  ctx: ServiceContext,
  wanted: readonly ItemRef[],
): Promise<Record<string, HistoryItem>> {
  const perType = await Promise.all(
    [...idsByType(wanted)].map(async ([type, ids]) => {
      const live = new Map((await readLive(ctx, type, ids)).map((row) => [row.id, row]));
      const missing = ids.filter((id) => !live.has(id));
      const recorded =
        missing.length > 0
          ? await readLastRecorded(ctx, type, missing)
          : new Map<string, JsonObject>();
      return ids.map((id): [string, HistoryItem] => {
        const row = live.get(id);
        if (!row) return [historyItemKey(type, id), recordedItem(type, recorded.get(id))];
        const { id: _id, ...item } = row;
        return [historyItemKey(type, id), { ...EMPTY, ...item }];
      });
    }),
  );
  return Object.fromEntries(perType.flat());
}

/** A deleted item named by its parent takes the parent's name and Currency, once read. */
function withParentName(key: string, item: HistoryItem, parents: HistoryItems): HistoryItem {
  const type = key.slice(0, key.indexOf(':')) as HistoryEntityType;
  const parentField = NAMED_BY_PARENT[type];
  if (item.name !== null || !parentField || item.parentId === null) return item;
  const parent = parents[historyItemKey(REFERENCE_FIELDS[parentField]!, item.parentId)];
  return parent ? { ...item, name: parent.name, currency: item.currency ?? parent.currency } : item;
}

/**
 * Names every item these entries are about or refer to. One deleted since goes by the name its
 * History last held.
 */
export async function loadHistoryItems(
  ctx: ServiceContext,
  entries: readonly HistoryEntry[],
): Promise<HistoryItems> {
  const items = await loadItems(ctx, entries.flatMap(refsOf));
  const parentRefs = Object.entries(items).flatMap(([key, { name, parentId }]) => {
    const field = NAMED_BY_PARENT[key.slice(0, key.indexOf(':')) as HistoryEntityType];
    return field && name === null ? refs(REFERENCE_FIELDS[field]!, [parentId]) : [];
  });
  const parents = { ...items, ...(await loadItems(ctx, parentRefs)) };
  return Object.fromEntries(
    Object.entries(parents).map(([key, item]) => [key, withParentName(key, item, parents)]),
  );
}
