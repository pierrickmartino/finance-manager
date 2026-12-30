import type { Queryable } from '../../db/client';
import { addDays } from '../fx/dates';
import type { DaySpan, ImportCoverage } from './coverage';

/** The days each of the given Accounts has a Manual transaction on. */
const SELECT_MANUAL_DAYS = `
  SELECT DISTINCT account_id AS "accountId", booking_date AS "day"
  FROM "transaction"
  WHERE is_manual AND account_id = ANY($1::uuid[])`;

/**
 * The given Accounts' Gaps, archived or not (GLOSSARY: Gap), by Account id, oldest first: the runs of days after the
 * first coverage starts and before the latest coverage ends that no committed Import covers,
 * leaving out each run that holds a Manual transaction on that Account, and the quiet days before the
 * Import that ended a Dormant state (`followsQuietDays`).
 */
export async function findGaps(
  db: Queryable,
  coverageById: ReadonlyMap<string, readonly ImportCoverage[]>,
): Promise<Map<string, DaySpan[]>> {
  const manualDays = await db.query<{ accountId: string; day: string }>(SELECT_MANUAL_DAYS, [
    [...coverageById.keys()],
  ]);
  const manualById = Map.groupBy(manualDays.rows, (row) => row.accountId);
  return new Map(
    [...coverageById].map(([accountId, imports]) => {
      const manual = (manualById.get(accountId) ?? []).map(({ day }) => day);
      return [accountId, gapsOf(imports, manual)];
    }),
  );
}

/**
 * One Account's Gaps, oldest first, from its committed Imports, whether it is archived or not
 * (the Ledger still reads an archived Account).
 */
export async function findAccountGaps(
  db: Queryable,
  accountId: string,
  imports: readonly ImportCoverage[],
): Promise<DaySpan[]> {
  const manualDays = await db.query<{ day: string }>(
    `SELECT DISTINCT booking_date AS "day" FROM "transaction"
     WHERE is_manual AND account_id = $1`,
    [accountId],
  );
  return gapsOf(
    imports,
    manualDays.rows.map(({ day }) => day),
  );
}

/** The holes between the Imports' spans, leaving out each one that holds a Manual day or was quiet. */
function gapsOf(imports: readonly ImportCoverage[], manualDays: readonly string[]): DaySpan[] {
  const quietUntil = new Set(
    imports.flatMap(({ from, followsQuietDays }) =>
      from !== null && followsQuietDays ? [addDays(from, -1)] : [],
    ),
  );
  return uncovered(spansOf(imports)).filter(
    (hole) =>
      !quietUntil.has(hole.to) && !manualDays.some((day) => day >= hole.from && day <= hole.to),
  );
}

/** The Imports that cover a span of days, as those spans. */
function spansOf(imports: readonly ImportCoverage[]): DaySpan[] {
  return imports.flatMap(({ from, to }) => (from !== null && to !== null ? [{ from, to }] : []));
}

/** The holes between the spans, from the first one's start to the last one's end. */
function uncovered(spans: DaySpan[]): DaySpan[] {
  const [first, ...rest] = spans.toSorted((a, b) =>
    a.from < b.from ? -1 : a.from > b.from ? 1 : 0,
  );
  if (!first) return [];
  const holes: DaySpan[] = [];
  let coveredTo = first.to;
  for (const span of rest) {
    const nextDay = addDays(coveredTo, 1);
    if (span.from > nextDay) holes.push({ from: nextDay, to: addDays(span.from, -1) });
    if (span.to > coveredTo) coveredTo = span.to;
  }
  return holes;
}
