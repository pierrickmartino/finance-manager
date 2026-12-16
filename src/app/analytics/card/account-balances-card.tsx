import type { AccountBalancesCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { AccountBalancesPrototype } from './account-balances.prototype';
import { CardTile } from './card-tile';

/** Account balances today by Bank: its strip says it all, amounts and total row, no headline. */
export function AccountBalancesCard({ card, className, heading }: CardProps<Card>) {
  return (
    <CardTile id={card.id} card={card} className={className} heading={heading} counted="Account">
      {/* PROTOTYPE (accounts split): was <BankStrip mark={card.strip} /> */}
      <AccountBalancesPrototype card={card} />
    </CardTile>
  );
}

/** AccountBalances's declaration: its empty line and how it is drawn. */
export const ACCOUNT_BALANCES_CARD: CardDeclaration<Card> = {
  empty: () => 'No Accounts yet. Add one to see where your money stands.',
  draw: (props) => <AccountBalancesCard {...props} />,
};
