import type { ReactNode } from 'react';
import type { AnalyticsCard } from '@/lib/analytics/cards';

/** What a Card's component is drawn with: its Card, its place, and its Period beside its title. */
export interface CardProps<Card extends AnalyticsCard> {
  card: Card;
  className?: string;
  /** Drawn beside the title: a pinnable Card's Period mark and dropdown. */
  titleAside?: ReactNode;
}

/** Everything Analytics needs to draw one Card, declared beside its component. */
export interface CardDeclaration<Card extends AnalyticsCard> {
  /**
   * What is missing when nothing it reports falls in its Period ("no expense"): the quiet line
   * says it of "this Period", or of a pinned Card's own Period by name.
   */
  empty: string;
  draw: (props: CardProps<Card>) => ReactNode;
}
