import { z } from 'zod';
import type { ServiceContext } from '../context';
import { NotFoundError, parseInput } from '../errors';
import { listTransactionsByIds, type TransactionListItem } from '../transactions';
import {
  MORTGAGE_FIGURES,
  readMortgageOverPeriod,
  type MortgageFigure,
  type MortgagePeriod,
  type MortgagePeriodInput,
  type TranchePeriod,
} from './period';

/** Which figure of a Mortgage over a Period to drill into: one Tranche's, or the Mortgage's. */
export interface MortgageDrillInput extends MortgagePeriodInput {
  figure: MortgageFigure;
  /** The Tranche's loan Account; the whole Mortgage when absent. */
  trancheId?: string;
}

/** A figure's Drill-down: the Transactions it sums, newest first. */
export interface MortgageDrill {
  period: MortgagePeriod;
  figure: MortgageFigure;
  /** The Tranche drilled into, or null for the whole Mortgage. */
  tranche: TranchePeriod | null;
  /** The figure in CHF; null when a Transaction has no rate to CHF. */
  chfAmountMinor: number | null;
  transactions: TransactionListItem[];
}

const drillInput = z.object({
  figure: z.enum(MORTGAGE_FIGURES, { error: 'Choose a figure' }),
  trancheId: z.string().optional(),
});

/** The Transactions behind one figure of the Mortgage over the Period (GLOSSARY: Drill-down). */
export async function listMortgageDrill(
  ctx: ServiceContext,
  id: string,
  input: MortgageDrillInput,
): Promise<MortgageDrill> {
  const { figure, trancheId } = parseInput(drillInput, {
    figure: input.figure,
    trancheId: input.trancheId,
  });
  const period = await readMortgageOverPeriod(ctx, id, input);
  const tranche =
    trancheId === undefined
      ? null
      : (period.tranches.find((candidate) => candidate.accountId === trancheId) ?? null);
  if (trancheId !== undefined && tranche === null) throw new NotFoundError('Tranche not found');
  const { chfAmountMinor, transactionIds } = tranche ? tranche[figure] : period[figure];
  return {
    period,
    figure,
    tranche,
    chfAmountMinor,
    transactions: await listTransactionsByIds(ctx, transactionIds),
  };
}
