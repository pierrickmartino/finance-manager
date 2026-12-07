import { dayInWords } from '@/lib/analytics/period';
import type { AnalyticsView } from '..';
import { listAccountBalances, type AccountBalance } from '../../accounts/balances';
import type { ServiceContext } from '../../context';
import { isShown } from '../../reporting/balances';
import { ACCOUNT_BALANCES } from '../account-balances';
import { chf } from './words';

/**
 * The Critique prompt's Account balances (spec #411, ticket #414): one line per Account the Card
 * counts, under the Account's own name, with its balance today in CHF at today's FX rate, then the
 * Card's total. Largest first, as the Card orders its Banks. The Card draws Banks, not Accounts, so the lines come from the same
 * `listAccountBalances` read at the view's today, kept to the Accounts the Card shows (`isShown`).
 * Only the Account's name and its CHF amount are said: never its Bank, IBAN, Currency or balance
 * in that Currency. One with no FX rate today is named as left out of the total, as on the page.
 */

/** Largest CHF balance first, as the Card's strip orders its Banks; those with no FX rate last. */
const magnitude = ({ chf: converted }: AccountBalance): number =>
  converted ? Math.abs(converted.amountMinor) : -1;
const byChf = (a: AccountBalance, b: AccountBalance): number => magnitude(b) - magnitude(a);

function balanceLine({ account, chf: converted }: AccountBalance): string {
  const amount = converted
    ? chf(converted.amountMinor)
    : 'no FX rate today, so left out of the total';
  return `- ${account.name}: ${amount}`;
}

export async function accountBalancesSection(
  { today, sections }: AnalyticsView,
  ctx: ServiceContext,
): Promise<string> {
  const [card, balances] = await Promise.all([
    sections.accountBalances,
    listAccountBalances(ctx, { date: today }),
  ]);
  const heading = [`## ${ACCOUNT_BALANCES}`, ''];
  if (card.isEmpty) return [...heading, 'No Account holds money today.'].join('\n');
  const total = card.strip.total === null ? 'no FX rate today' : chf(card.strip.total);
  return [
    ...heading,
    `Today, ${dayInWords(today, true)}, each Account converted to CHF at today's FX rate.`,
    '',
    ...balances.filter(isShown).sort(byChf).map(balanceLine),
    '',
    `Total: ${total}`,
  ].join('\n');
}
