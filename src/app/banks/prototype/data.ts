/* PROTOTYPE, throwaway: what the variants read, on top of today's page's own summaries. */
import 'server-only';
import { monthIndex, monthStart, addDays } from '@/lib/dates';
import { logoUrl } from '@/lib/website';
import type { AccountBalance } from '@/server/services/accounts/balances';
import type { ServiceContext } from '@/server/services/context';
import { swissToday } from '@/server/services/fx/dates';
import { listNetWorthLines } from '@/server/services/reporting/net-worth-lines';
import type { BankSummary } from '../view';
import type { ProtoFlow, VariantProps } from './shared';

const MONTHS = 12;

/** One row per Transfer: its paying side, in CHF at its day's FX rate. Split lines count too. */
const FLOWS = `
  WITH leg AS (
    SELECT t.transfer_id, t.account_id, t.amount_minor, t.booking_date, t.currency
    FROM "transaction" t WHERE t.transfer_id IS NOT NULL
    UNION ALL
    SELECT sl.transfer_id, t.account_id, sl.amount_minor, t.booking_date, t.currency
    FROM split_line sl JOIN "transaction" t ON t.id = sl.transaction_id
    WHERE sl.transfer_id IS NOT NULL)
  SELECT a.bank_id AS "from", b.bank_id AS "to", to_char(o.booking_date, 'YYYY-MM') AS month,
         count(*)::integer AS count,
         round(sum(-o.amount_minor * CASE WHEN o.currency = 'CHF' THEN 1 ELSE coalesce(r.rate_to_chf, 0) END))::bigint AS "chfMinor"
  FROM leg o
  JOIN leg i ON i.transfer_id = o.transfer_id AND i.amount_minor > 0
  JOIN account a ON a.id = o.account_id
  JOIN account b ON b.id = i.account_id
  LEFT JOIN LATERAL (
    SELECT rate_to_chf FROM fx_rate f WHERE f.currency = o.currency AND f.date <= o.booking_date
    ORDER BY f.date DESC LIMIT 1) r ON true
  WHERE o.amount_minor < 0 AND o.booking_date >= $1 AND o.booking_date <= $2
  GROUP BY 1, 2, 3`;

export async function readPrototype(
  ctx: ServiceContext,
  summaries: BankSummary<AccountBalance>[],
): Promise<VariantProps> {
  const today = swissToday();
  const thisMonth = monthIndex(today);
  // Twelve months, this one included, and the month end before the first as where they start.
  const months = Array.from({ length: MONTHS }, (_, i) =>
    monthStart(thisMonth - MONTHS + 1 + i).slice(0, 7),
  );
  const dates = [
    ...Array.from({ length: MONTHS }, (_, i) =>
      addDays(monthStart(thisMonth - MONTHS + 1 + i), -1),
    ),
    today,
  ];
  const [lines, flows] = await Promise.all([
    listNetWorthLines(ctx, { dates }),
    ctx.db.query<{ from: string; to: string; month: string; count: number; chfMinor: number }>(
      FLOWS,
      [`${months[0]}-01`, today],
    ),
  ]);

  const byPair = new Map<string, ProtoFlow>();
  for (const { from, to, month, count, chfMinor } of flows.rows) {
    const key = `${from}>${to}`;
    const flow = byPair.get(key) ?? {
      key,
      from,
      to,
      byMonth: months.map(() => 0),
      countByMonth: months.map(() => 0),
    };
    const at = months.indexOf(month);
    byPair.set(key, {
      ...flow,
      byMonth: flow.byMonth.map((v, i) => (i === at ? v + Number(chfMinor) : v)),
      countByMonth: flow.countByMonth.map((v, i) => (i === at ? v + count : v)),
    });
  }

  return {
    dates,
    months,
    flows: [...byPair.values()],
    banks: summaries.map(({ bank, accounts, activeCount, chfMinor, missingRates, byCurrency }) => ({
      id: bank.id,
      name: bank.name,
      website: bank.website,
      logo: logoUrl(bank.website),
      activeCount,
      chfMinor,
      missingRates,
      byCurrency,
      accounts: accounts.map(({ account, balanceMinor, chf }) => ({
        id: account.id,
        name: account.name,
        kind: account.kind,
        currency: account.currency,
        iban: account.iban,
        isArchived: account.archivedAt !== null,
        balanceMinor,
        chfMinor: balanceMinor === 0 ? 0 : (chf?.amountMinor ?? null),
      })),
      history: dates.map((_, d) =>
        lines.accounts
          .filter(({ account }) => account.bankId === bank.id && !account.archivedAt)
          .reduce((sum, line) => sum + (line.balances[d]?.chf?.amountMinor ?? 0), 0),
      ),
    })),
  };
}
