import type { ReactNode } from 'react';
import type { AnalyticsCard } from '@/lib/analytics/cards';
import type { SectionTitleLevel } from '../section-title';

/** What a Card's component is drawn with: its Card, its place, and its Period beside its title. */
export interface CardProps<Card extends AnalyticsCard> {
  card: Card;
  className?: string;
  /** Drawn beside the title: a pinnable Card's Period mark and dropdown. */
  titleAside?: ReactNode;
  /** Its title's level: h3 under its group's heading unless said. */
  heading?: SectionTitleLevel;
}

/** Everything Analytics needs to draw one Card, declared beside its component. */
export interface CardDeclaration<Card extends AnalyticsCard> {
  /**
   * Its quiet line when nothing it reports falls in its Period, a sentence of its own so no two
   * Cards say the same: `when` is "in this Period", or a pinned Card's own Period by name ("in
   * the year to date"); a Card that reads no Period (Account balances) has it blank. It may
   * carry a link to where the gap is fixed (the EUR FX rate Card's to the Accounts page).
   */
  empty: (when: string) => ReactNode;
  /**
   * What it says above its empty line too, so an empty Card still says it (the EUR FX rate Card's
   * Stale notice): none unless said.
   */
  notice?: (card: Card) => ReactNode;
  draw: (props: CardProps<Card>) => ReactNode;
}
