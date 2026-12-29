import { listAccounts } from '../accounts';
import type { ServiceContext } from '../context';
import { loadRateTable } from '../fx';
import { BASE_CURRENCY } from '../fx/constants';
import type { DateSpan } from '../reporting/periods';
import { accountSteps, loadBalanceMovements } from './balance-movements';
import { sum } from './figures';
import { measureTransferSlippage } from './transfer-slippage';

/**
 * The FX effect (GLOSSARY: FX effect; ADR-0041), measured rather than taken as a remainder: what
 * FX rates moving did to Net worth. For each Account outside the Base currency, its balance at a
 * stretch's start and each amount in or out of it since are valued at the rate at the stretch's
 * end instead of the rate on their own date (ADR-0002's daily rates, the rate on the date or the
 * most recent earlier one). Balances are the computed ones Net worth reads (ADR-0014).
 *
 * An amount in or out is a Transaction, whole, at its own rate as the flows convert it; or any
 * other change of balance (an opening balance, a Balance snapshot), at its date's rate. Valued so,
 * a stretch's FX effect is its Accounts' change in CHF less those amounts in CHF, and the FX
 * effects of consecutive stretches add up to that of the whole.
 *
 * Each cross-currency Transfer completed within a stretch adds its slippage against the day's FX
 * rate (./transfer-slippage).
 */

/** One part of the FX effect: an Account's, or what Transfers between Currencies gained or lost. */
export interface FxEffectPart {
  label: string;
  /** CHF minor units. */
  value: number;
}

/** The part of the cross-currency Transfers' slippage. */
export const TRANSFER_PART = 'Transfers between Currencies';

export interface FxEffect {
  /** Per stretch between consecutive dates asked, CHF minor units. */
  steps: number[];
  /** What makes it up over all the dates, nothing at zero: each Account, then the Transfers. */
  parts: FxEffectPart[];
  /** Accounts outside the Base currency left out for want of an FX rate. */
  unconverted: number;
  /** Whether any Account outside the Base currency holds or moves money over the dates. */
  isExposed: boolean;
}

/**
 * The FX effect over each stretch between consecutive `dates` (oldest first, each read at the end
 * of its day), over every Account outside the Base currency.
 */
export async function measureFxEffect(
  ctx: ServiceContext,
  dates: readonly string[],
): Promise<FxEffect> {
  const none: FxEffect = {
    steps: dates.slice(1).map(() => 0),
    parts: [],
    unconverted: 0,
    isExposed: false,
  };
  const accounts = (await listAccounts(ctx)).filter(({ currency }) => currency !== BASE_CURRENCY);
  if (accounts.length === 0 || dates.length < 2) return none;
  const span: DateSpan = { from: dates[0]!, to: dates.at(-1)! };
  const [{ transactions, others, balanceAt }, rates, slippage] = await Promise.all([
    loadBalanceMovements(ctx, accounts, dates),
    loadRateTable(ctx, span),
    measureTransferSlippage(ctx, span),
  ]);
  const movements = [...transactions, ...others];
  const perAccount = accounts.map((account) =>
    accountSteps(
      account,
      dates,
      balanceAt,
      movements.filter((movement) => movement.accountId === account.id),
      rates,
    ),
  );
  const parts: FxEffectPart[] = [
    ...accounts.map((account, a) => ({
      label: account.name,
      value: sum(perAccount[a]!.map((step) => step ?? 0)),
    })),
    {
      label: TRANSFER_PART,
      value: sum(
        slippage
          .filter(({ date }) => date > span.from && date <= span.to)
          .map(({ amountMinor }) => amountMinor),
      ),
    },
  ];
  return {
    parts: parts.filter((part) => part.value !== 0),
    steps: none.steps.map(
      (_, index) =>
        sum(perAccount.map((steps) => steps[index] ?? 0)) +
        sum(
          slippage
            .filter(({ date }) => date > dates[index]! && date <= dates[index + 1]!)
            .map(({ amountMinor }) => amountMinor),
        ),
    ),
    unconverted: perAccount.filter((steps) => steps.includes(null)).length,
    isExposed:
      transactions.length > 0 ||
      movements.some((movement) => movement.amountMinor !== 0) ||
      accounts.some((account) => dates.some((date) => balanceAt({ account, date }) !== 0)),
  };
}
