import type { AccountBalancesCard as Card } from '@/lib/analytics/cards';
import { BankStrip } from './bank-strip';
import { CardTile } from './card-tile';

/** Account balances today by Bank: its strip says it all, amounts and total row, no headline. */
export function AccountBalancesCard({ card, className }: { card: Card; className?: string }) {
  return (
    <CardTile id={card.id} card={card} className={className} counted="Account">
      <BankStrip mark={card.strip} />
    </CardTile>
  );
}
