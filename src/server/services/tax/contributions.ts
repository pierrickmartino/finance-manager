import type { TaxYearDates } from '@/lib/tax/year';
import { listAccounts, type Account } from '../accounts';
import type { ServiceContext } from '../context';
import { listHolders, type Holder } from '../pension';
import { listTransactionsByIds, type TransactionListItem } from '../transactions';
import { sumInChf, type NativeTaxAmount, type TaxAmount } from './amounts';

/** The 3a contributions of a Tax year (GLOSSARY), and the money into a 3a that is none. */
export interface Contributions {
  /** By Holder's name, then the 3a Accounts with no Holder. */
  byHolder: HolderContributions[];
  /** Oldest first. */
  notCounted: NotCountedAmount[];
}

/** What the amounts of a Holder or a 3a Account add up to. */
interface ContributionTotal {
  /** CHF minor units. */
  chfMinor: number;
  /** Amounts left out of `chfMinor`, having no FX rate yet. */
  unconvertedCount: number;
}

export interface HolderContributions extends ContributionTotal {
  /** Null for the 3a Accounts with no Holder. */
  holder: Holder | null;
  /** By Bank, then name, archived ones last. */
  accounts: AccountContributions[];
}

export interface AccountContributions extends ContributionTotal {
  id: string;
  name: string;
  bankName: string;
}

/**
 * Money into a 3a Account that no Transfer links to where it came from: interest, or a payment
 * still to link.
 */
export interface NotCountedAmount {
  transaction: TransactionListItem;
  /** The Split line's id; null when the whole Transaction is meant. */
  lineId: string | null;
  /** Minor units of the Transaction's Currency: the line's amount for a Split line. */
  amountMinor: number;
}

/** Money into 3a Accounts, told apart by whether it counts as a 3a contribution. */
export interface MoneyInto3a {
  contributions: NativeTaxAmount[];
  others: NativeTaxAmount[];
}

/** The other side of the Transfer is on a 3a Account too; false without a Transfer. */
const IS_MOVE_BETWEEN_3A = `EXISTS (
  SELECT 1
  FROM "transaction" o
  LEFT JOIN split_line ol ON ol.transaction_id = o.id
  JOIN account oa ON oa.id = o.account_id
  WHERE coalesce(ol.transfer_id, o.transfer_id) = coalesce(sl.transfer_id, t.transfer_id)
    AND o.account_id <> t.account_id AND oa.kind = '3a')`;

/**
 * What came into the 3a Accounts in the year, by the day it was booked there: whole Transactions,
 * or the Split lines in place of a split one (ADR-0005). Only a Transfer side is a contribution;
 * a move between 3a Accounts is left out altogether. Indirect amortisation is read apart: it needs
 * no Transfer, and a Pledged 3a.
 */
export async function loadMoneyInto3a(
  ctx: ServiceContext,
  { from, to }: Pick<TaxYearDates, 'from' | 'to'>,
): Promise<MoneyInto3a> {
  const result = await ctx.db.query<NativeTaxAmount & { isTransfer: boolean }>(
    `SELECT t.id AS "transactionId", sl.id AS "lineId", t.booking_date AS "bookingDate",
            t.account_id AS "accountId", c.id AS "categoryId", g.type AS "categoryType",
            CASE WHEN sl.id IS NULL THEN t.tranche_id ELSE sl.tranche_id END AS "trancheId",
            coalesce(sl.amount_minor, t.amount_minor) AS "amountMinor",
            t.currency::text AS currency,
            coalesce(sl.transfer_id, t.transfer_id) IS NOT NULL AS "isTransfer"
     FROM "transaction" t
     JOIN account a ON a.id = t.account_id
     LEFT JOIN split_line sl ON sl.transaction_id = t.id
     LEFT JOIN category c ON c.id = coalesce(sl.category_id, t.category_id)
     LEFT JOIN category_group g ON g.id = c.group_id
     WHERE a.kind = '3a' AND t.booking_date BETWEEN $1 AND $2
       AND coalesce(sl.amount_minor, t.amount_minor) > 0 AND NOT ${IS_MOVE_BETWEEN_3A}
     ORDER BY t.booking_date, t.entry_order, sl.id`,
    [from, to],
  );
  const amountsWhere = (isContribution: boolean): NativeTaxAmount[] =>
    result.rows
      .filter(({ isTransfer }) => isTransfer === isContribution)
      .map(({ isTransfer: _isTransfer, ...amount }) => amount);
  return { contributions: amountsWhere(true), others: amountsWhere(false) };
}

/** Totals the contributions per Holder and 3a Account, and names the Transactions not counted. */
export async function readContributions(
  ctx: ServiceContext,
  { to }: Pick<TaxYearDates, 'to'>,
  { contributions, others }: { contributions: readonly TaxAmount[]; others: NativeTaxAmount[] },
): Promise<Contributions> {
  const [accounts, holders, notCounted] = await Promise.all([
    listAccounts(ctx),
    listHolders(ctx),
    nameNotCounted(ctx, others),
  ]);
  const byAccount = Map.groupBy(contributions, ({ accountId }) => accountId);
  const listed = accounts.filter(
    (account) =>
      account.kind === '3a' && (byAccount.has(account.id) || isOpenByYearEnd(account, to)),
  );
  const byHolder = [...holders, null].flatMap((holder) => {
    const held = listed.filter(({ holderId }) => holderId === (holder?.id ?? null));
    if (held.length === 0) return [];
    const amounts = held.flatMap(({ id }) => byAccount.get(id) ?? []);
    return {
      holder,
      ...sumInChf(amounts),
      accounts: held.map(({ id, name, bankName }) => ({
        id,
        name,
        bankName,
        ...sumInChf(byAccount.get(id) ?? []),
      })),
    };
  });
  return { byHolder, notCounted };
}

/** Whether a 3a Account is listed with no contribution: opened by the year's last day, and kept. */
const isOpenByYearEnd = ({ archivedAt, openingDate }: Account, to: string): boolean =>
  archivedAt === null && (openingDate === null || openingDate <= to);

async function nameNotCounted(
  ctx: ServiceContext,
  amounts: readonly NativeTaxAmount[],
): Promise<NotCountedAmount[]> {
  const ids = [...new Set(amounts.map(({ transactionId }) => transactionId))];
  const transactions = new Map(
    (await listTransactionsByIds(ctx, ids)).map((transaction) => [transaction.id, transaction]),
  );
  return amounts.flatMap(({ transactionId, lineId, amountMinor }) => {
    const transaction = transactions.get(transactionId);
    return transaction ? [{ transaction, lineId, amountMinor }] : [];
  });
}
