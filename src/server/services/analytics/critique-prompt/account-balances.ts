import { dayInWords } from '@/lib/analytics/period';
import type { AccountBalance } from '../../accounts/balances';
import { isShown } from '../../reporting/balances';
import { ACCOUNT_BALANCES } from '../account-balances';
import { chf } from './format';
import type { CritiqueInput } from '.';

/**
 * The Critique prompt's Account balances: one line per Account the Card counts, under the Account's
 * own name, with its balance today in CHF at today's FX rate, then the Card's subtotals (Liquid
 * assets, Locked, Real Estate and Debt, each only when the Card shows it) and its Net worth, and the
 * Pension assets' total beside it when they are worth something (ADR-0048). Real Estate is said as
 * its subtotal only, never by name, and so are the Pension assets, with no Holder and no figure of
 * one Holder's. Life policies count in the Liquid assets and Locked subtotals, which the prompt says
 * without naming or listing any, since the Accounts alone don't add up to them. Largest first, as the Card orders its Banks. The Card draws Banks, not Accounts, so the lines come from the
 * prompt's `accountBalances`, read at the view's today, kept to the Accounts the Card shows
 * (`isShown`). Only the Account's name and its CHF amount are said: never its Bank, IBAN, Currency
 * or balance in that Currency. One with no FX rate today is named as left out of the total, as on
 * the page.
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

export async function accountBalancesSection({
  today,
  sections,
  accountBalances,
}: CritiqueInput): Promise<string> {
  const card = await sections.accountBalances;
  const heading = [`## ${ACCOUNT_BALANCES}`, ''];
  if (card.isEmpty) return [...heading, 'No Account holds money today.'].join('\n');
  const amount = (total: number | null) => (total === null ? 'no FX rate today' : chf(total));
  const subtotal = (label: string, { items, total }: { items: unknown[]; total: number | null }) =>
    items.length > 0 ? [`${label}: ${amount(total)}`] : [];
  return [
    ...heading,
    `Today, ${dayInWords(today, true)}, each Account converted to CHF at today's FX rate.`,
    '',
    ...accountBalances.filter(isShown).toSorted(byChf).map(balanceLine),
    '',
    ...(card.net.lifePolicyCount > 0
      ? [
          'Liquid assets and Locked also count Life policies at their surrender value, not listed here.',
        ]
      : []),
    ...subtotal('Liquid assets', card.liquidAssets),
    ...subtotal('Locked', card.locked),
    ...subtotal('Real Estate', card.realEstate),
    ...subtotal('Debt', card.debt),
    `Net worth: ${amount(card.net.total)}`,
    ...(card.pension
      ? [
          `Pension assets, before tax and not counted in Net worth: ${chf(card.pension.assetsMinor)}`,
        ]
      : []),
  ].join('\n');
}
