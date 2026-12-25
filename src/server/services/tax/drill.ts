import { NO_HOLDER_ID, type TaxDrillSection, type TaxDrillTarget } from '@/lib/tax/links';
import type { TaxYearDates } from '@/lib/tax/year';
import { getAccount, listAccounts } from '../accounts';
import { findCategory } from '../categories/model';
import type { ServiceContext } from '../context';
import { NotFoundError } from '../errors';
import { findHolder } from '../pension/holders';
import { listTransactionsByIds, type TransactionListItem } from '../transactions';
import { sumInChf, type TaxAmount } from './amounts';
import type { TaxTotal } from './breakdown';
import { amountsForTranches, loadMortgagesWithTranches } from './mortgage-interest';
import { listCategoryMarks, listTaxGroups } from './tax-groups';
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
  amounts: TaxAmount[];
}

type ReadSectionTotal = (
  ctx: ServiceContext,
  id: string,
  year: TaxYearAmounts,
) => Promise<SectionTotal>;

async function readTaxGroup(
  ctx: ServiceContext,
  id: string,
  { underCategories }: TaxYearAmounts,
): Promise<SectionTotal> {
  const [groups, categories] = await Promise.all([listTaxGroups(ctx), listCategoryMarks(ctx)]);
  const group = groups.find((taxGroup) => taxGroup.id === id);
  if (!group) throw new NotFoundError('Tax group not found');
  const marked = new Set(
    categories.filter(({ taxGroupId }) => taxGroupId === id).map((category) => category.id),
  );
  return {
    name: group.name,
    amounts: underCategories.filter(
      ({ categoryId }) => categoryId !== null && marked.has(categoryId),
    ),
  };
}

async function readCategory(
  ctx: ServiceContext,
  id: string,
  { underCategories }: TaxYearAmounts,
): Promise<SectionTotal> {
  const { name } = await findCategory(ctx.db, id);
  return { name, amounts: underCategories.filter(({ categoryId }) => categoryId === id) };
}

async function readMortgage(
  ctx: ServiceContext,
  id: string,
  { mortgageInterest }: TaxYearAmounts,
): Promise<SectionTotal> {
  const mortgages = await loadMortgagesWithTranches(ctx);
  const mortgage = mortgages.find((candidate) => candidate.id === id);
  if (!mortgage) throw new NotFoundError('Mortgage not found');
  return {
    name: `Mortgage interest, ${mortgage.name}`,
    amounts: amountsForTranches(mortgageInterest, mortgage.trancheIds),
  };
}

async function readContribution(
  ctx: ServiceContext,
  id: string,
  { into3a }: TaxYearAmounts,
): Promise<SectionTotal> {
  const holder = id === NO_HOLDER_ID ? null : await findHolder(ctx.db, id);
  const accounts = await listAccounts(ctx);
  const held = new Set(
    accounts
      .filter(({ holderId }) => holderId === (holder?.id ?? null))
      .map((account) => account.id),
  );
  return {
    name: `3a contributions, ${holder?.name ?? 'No Holder'}`,
    amounts: into3a.contributions.filter(({ accountId }) => held.has(accountId)),
  };
}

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
