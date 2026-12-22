import type { AccountBalancesCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { BankStrip, NetRow, PensionRow } from './bank-strip';
import { CardTile } from './card-tile';

/**
 * Account balances today by Bank, Life policies among them, no headline: the Liquid assets, Locked, Real Estate and Debt
 * strips, each when something counts on it and closed by its subtotal, then Net worth and, once
 * a Pension asset is worth something, Net worth including pension.
 */
export function AccountBalancesCard({ card, className, heading }: CardProps<Card>) {
  return (
    <CardTile id={card.id} card={card} className={className} heading={heading} counted="Account">
      <div className="flex flex-col gap-5">
        {card.liquidAssets.items.length > 0 && (
          <BankStrip mark={card.liquidAssets} label="Liquid assets" />
        )}
        {card.locked.items.length > 0 && <BankStrip mark={card.locked} label="Locked" />}
        {card.realEstate.items.length > 0 && (
          <BankStrip mark={card.realEstate} label="Real Estate" />
        )}
        {card.debt.items.length > 0 && <BankStrip mark={card.debt} label="Debt" />}
        <div className="flex flex-col gap-2">
          <NetRow net={card.net} />
          {card.pension && <PensionRow pension={card.pension} />}
        </div>
      </div>
    </CardTile>
  );
}

/** AccountBalances's declaration: its empty line and how it is drawn. */
export const ACCOUNT_BALANCES_CARD: CardDeclaration<Card> = {
  empty: () => 'No Accounts yet. Add one to see where your money stands.',
  draw: (props) => <AccountBalancesCard {...props} />,
};
