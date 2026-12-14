import { z } from 'zod';
import type { ServiceContext } from '../context';
import { NotFoundError, parseInput } from '../errors';
import { listTransactionsByIds, type TransactionListItem } from '../transactions';
import {
  MORTGAGE_FIGURES,
  readMortgageOverPeriod,
  type MortgageFigure,
  type MortgageFigureTotal,
  type MortgagePeriod,
  type MortgagePeriodInput,
  type PledgedPeriod,
  type TranchePeriod,
} from './period';

/**
 * Which figure of a Mortgage over a Period to drill into: one Tranche's, one Pledged 3a's, or the
 * Mortgage's.
 */
export interface MortgageDrillInput extends MortgagePeriodInput {
  figure: MortgageFigure;
  /** The Tranche; the whole Mortgage when absent. */
  trancheId?: string;
  /** The Pledged 3a Account, for its Indirect amortisation; the whole Mortgage when absent. */
  pledgedId?: string;
}

/** A figure's Drill-down: the Transactions it sums, newest first. */
export interface MortgageDrill {
  period: MortgagePeriod;
  figure: MortgageFigure;
  /** The Tranche drilled into, or null for the whole Mortgage. */
  tranche: TranchePeriod | null;
  /** The Pledged 3a drilled into, or null. */
  pledged: PledgedPeriod | null;
  /** The figure in CHF; null when a Transaction has no rate to CHF. */
  chfAmountMinor: number | null;
  transactions: TransactionListItem[];
}

const drillInput = z.object({
  figure: z.enum(MORTGAGE_FIGURES, { error: 'Choose a figure' }),
  trancheId: z.string().optional(),
  pledgedId: z.string().optional(),
});

/** What a figure is made of, on whatever holds it; undefined when it holds no such figure. */
function figureOn(
  holder: TranchePeriod | PledgedPeriod | MortgagePeriod,
  figure: MortgageFigure,
): MortgageFigureTotal | undefined {
  return (holder as Partial<Record<MortgageFigure, MortgageFigureTotal>>)[figure];
}

function findOrThrow<T>(
  candidates: readonly T[],
  id: string | undefined,
  idOf: (candidate: T) => string,
  message: string,
): T | null {
  if (id === undefined) return null;
  const found = candidates.find((candidate) => idOf(candidate) === id);
  if (!found) throw new NotFoundError(message);
  return found;
}

/** The Transactions behind one figure of the Mortgage over the Period (GLOSSARY: Drill-down). */
export async function listMortgageDrill(
  ctx: ServiceContext,
  id: string,
  input: MortgageDrillInput,
): Promise<MortgageDrill> {
  const { figure, trancheId, pledgedId } = parseInput(drillInput, {
    figure: input.figure,
    trancheId: input.trancheId,
    pledgedId: input.pledgedId,
  });
  const period = await readMortgageOverPeriod(ctx, id, input);
  const tranche = findOrThrow(period.tranches, trancheId, (row) => row.id, 'Tranche not found');
  const pledged = findOrThrow(
    period.pledged,
    pledgedId,
    (row) => row.accountId,
    'Pledged 3a not found',
  );
  const values = figureOn(tranche ?? pledged ?? period, figure);
  if (!values) throw new NotFoundError('Figure not found');
  const { chfAmountMinor, transactionIds } = values;
  return {
    period,
    figure,
    tranche,
    pledged,
    chfAmountMinor,
    transactions: await listTransactionsByIds(ctx, transactionIds),
  };
}
