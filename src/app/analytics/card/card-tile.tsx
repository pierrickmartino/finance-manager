import type { ReactNode } from 'react';
import { CARD_TILE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import type { CardBase, CardId } from '@/lib/analytics/cards';
import { cardTitleId } from '@/lib/analytics/links';
import { UnconvertedNote } from '../section';
import { SectionTitle, type SectionTitleLevel } from '../section-title';

interface CardTileProps {
  id: CardId;
  card: CardBase;
  className?: string;
  /** Drawn beside the title: a pinnable Card's Period mark and dropdown. */
  titleAside?: ReactNode;
  /** Its title's level: h3 under its group's heading unless said. */
  heading?: SectionTitleLevel;
  /** Under the title: a Card's legend or its lead. */
  header?: ReactNode;
  /** What its figures leave out for want of an FX rate: Transactions unless said. */
  counted?: 'Transaction' | 'Account';
  /** The Card's mark, then anything under it. */
  children: ReactNode;
}

/**
 * The frame every Card of Analytics shares (GLOSSARY: Card): its name and Period beside it, what
 * sits under the title, what its figures leave out, then its mark.
 */
export function CardTile({
  id,
  card,
  className = '',
  titleAside,
  heading = 'h3',
  header,
  counted = 'Transaction',
  children,
}: CardTileProps) {
  const titleId = cardTitleId(id);
  return (
    <section
      aria-labelledby={titleId}
      className={`${CARD_TILE_CLASS} flex flex-col gap-4 ${className}`}
    >
      <div>
        <TitleRow aside={titleAside}>
          <SectionTitle level={heading} id={titleId}>
            {card.name}
          </SectionTitle>
        </TitleRow>
        {header}
      </div>
      {card.unconvertedCount > 0 && (
        <UnconvertedNote count={card.unconvertedCount} counted={counted} />
      )}
      {children}
    </section>
  );
}
