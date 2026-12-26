import {
  NO_HOLDER_ID,
  NO_HOLDER_NAME,
  type TaxDrillSection,
  type TaxDrillTarget,
} from '@/lib/tax/links';
import type { TaxYearDates } from '@/lib/tax/year';
import { getAccount } from '../accounts';
import { findCategory } from '../categories/model';
import type { ServiceContext } from '../context';
import { NotFoundError } from '../errors';
import { findHolder } from '../pension/holders';
import { listTransactionsByIds, type TransactionListItem } from '../transactions';
import { sumInChf, type TaxAmount, type TaxTotal } from './amounts';
import { listTaxGroups } from './tax-groups';
import { loadTaxYearAmounts, type TaxYearAmounts, type TaxYearInput } from './year-amounts';

/** One amount behind a total, with the Transaction it is, or is a Split line of. */
export interface TaxDrillAmount extends TaxAmount {
  transaction: TransactionListItem;
}

/** The Drill-down (GLOSSARY) of one total of the Tax file. */
export interface TaxDrill extends TaxYearDates, TaxTotal {
  year: number;
  /** What the total is of: a Tax group's name, or "Mortgage interest, Home". */
  name: string;
  /** The Account it is limited to; null for all of them. */
  accountName: string | null;
  /** Newest first; those with no FX rate are listed too, though not counted. */
  amounts: TaxDrillAmount[];
}

export type TaxDrillInput = TaxDrillTarget & Pick<TaxYearInput, 'today'>;

/** What one section's total is of, and the amounts it adds up. */
interface SectionTotal {
  name: string;
  amounts: readonly TaxAmount[];
}

type ReadSectionTotal = (
  ctx: ServiceContext,
  id: string,
  year: TaxYearAmounts,
) => Promise<SectionTotal>;

const readTaxGroup: ReadSectionTotal = async (ctx, id, { counted }) => {
  const group = (await listTaxGroups(ctx)).find((taxGroup) => taxGroup.id === id);
  if (!group) throw new NotFoundError('Tax group not found');
  return { name: group.name, amounts: counted.byTaxGroup.get(id) ?? [] };
};

const readCategory: ReadSectionTotal = async (ctx, id, { counted }) => {
  const { name } = await findCategory(ctx.db, id);
  return { name, amounts: counted.byCategory.get(id) ?? [] };
};

const readMortgage: ReadSectionTotal = async (_ctx, id, { counted, names }) => {
  const mortgage = names.mortgages.find((candidate) => candidate.id === id);
  if (!mortgage) throw new NotFoundError('Mortgage not found');
  return {
    name: `Mortgage interest, ${mortgage.name}`,
    amounts: counted.byMortgage.get(id) ?? [],
  };
};

const readContribution: ReadSectionTotal = async (ctx, id, { counted }) => {
  const holder = id === NO_HOLDER_ID ? null : await findHolder(ctx.db, id);
  return {
    name: `3a contributions, ${holder?.name ?? NO_HOLDER_NAME}`,
    amounts: counted.byHolder.get(holder?.id ?? null) ?? [],
  };
};

/** How each section finds the amounts of one of its totals. */
const SECTIONS: Record<TaxDrillSection, ReadSectionTotal> = {
  'tax-group': readTaxGroup,
  category: readCategory,
  mortgage: readMortgage,
  contribution: readContribution,
};

/** Reads the amounts behind one total: the very rows the Tax file adds up. */
export async function readTaxDrill(ctx: ServiceContext, input: TaxDrillInput): Promise<TaxDrill> {
  const { year, today, section, id, accountId } = input;
  const yearAmounts = await loadTaxYearAmounts(ctx, { year, today });
  const [total, account] = await Promise.all([
    SECTIONS[section](ctx, id, yearAmounts),
    accountId === undefined ? null : getAccount(ctx, accountId),
  ]);
  const amounts = account
    ? total.amounts.filter((amount) => amount.accountId === account.id)
    : total.amounts;
  return {
    year,
    ...yearAmounts.dates,
    name: total.name,
    accountName: account?.name ?? null,
    ...sumInChf(amounts),
    amounts: await withTransactions(ctx, newestFirst(amounts)),
  };
}

const newestFirst = (amounts: readonly TaxAmount[]): TaxAmount[] =>
  amounts.toSorted((a, b) => b.bookingDate.localeCompare(a.bookingDate));

/** Puts beside each amount the Transaction it is, or is a Split line of. */
export async function withTransactions<Amount extends TaxAmount>(
  ctx: ServiceContext,
  amounts: readonly Amount[],
): Promise<(Amount & Pick<TaxDrillAmount, 'transaction'>)[]> {
  const ids = [...new Set(amounts.map(({ transactionId }) => transactionId))];
  const transactions = await listTransactionsByIds(ctx, ids);
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  return amounts.flatMap((amount) => {
    const transaction = byId.get(amount.transactionId);
    return transaction ? { ...amount, transaction } : [];
  });
}
