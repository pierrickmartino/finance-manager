import {
  analyticsHref,
  sectionPeriodInSentence,
  type PinnableSection,
} from '@/lib/analytics/period';
import type { AnalyticsCard, CardId } from '@/lib/analytics/cards';
import type { Pinnable, SectionReading } from '@/server/services/analytics';
import { ACCOUNT_BALANCES_CARD } from './card/account-balances-card';
import { CapitalMovementsPrototype } from './card/capital-movements-prototype';
import { EmptyCardChange } from './card/card-change';
import type { CardDeclaration } from './card/card-declaration';
import { EUR_FX_RATE_CARD } from './card/eur-fx-rate-card';
import { INCOME_BY_CATEGORY_CARD } from './card/income-by-category-card';
import { INCOME_VS_EXPENSE_CARD } from './card/income-vs-expense-card';
import { PROFIT_PER_INTERVAL_CARD } from './card/profit-per-interval-card';
import { SPENDING_BY_CATEGORY_CARD } from './card/spending-by-category-card';
import { CardPeriod } from './card-period';
import type { SectionTitleLevel } from './section-title';
import { SectionCard, SectionEmpty } from './section';

/** Capital movements' declaration, kept here: its component's module is a client one. */
const CAPITAL_MOVEMENTS_CARD: CardDeclaration<Extract<AnalyticsCard, { id: 'capital-movements' }>> =
  {
    empty: (when) => `No Capital moved ${when}.`,
    notice: ({ comparison }) => (
      <EmptyCardChange change={comparison.changes?.net ?? null} name="Net" />
    ),
    draw: (props) => <CapitalMovementsPrototype {...props} />,
  };

/** Every Card's declaration, by its id. */
const CARDS: { [Id in CardId]: CardDeclaration<Extract<AnalyticsCard, { id: Id }>> } = {
  'income-vs-expense': INCOME_VS_EXPENSE_CARD,
  'capital-movements': CAPITAL_MOVEMENTS_CARD,
  'income-by-category': INCOME_BY_CATEGORY_CARD,
  'spending-by-category': SPENDING_BY_CATEGORY_CARD,
  'profit-per-interval': PROFIT_PER_INTERVAL_CARD,
  'account-balances': ACCOUNT_BALANCES_CARD,
  'eur-fx-rate': EUR_FX_RATE_CARD,
};

/** A Card's declaration: the one its id names, so of that Card's own variant. */
const declarationOf = <Card extends AnalyticsCard>(card: Card): CardDeclaration<Card> =>
  CARDS[card.id] as unknown as CardDeclaration<Card>;

/**
 * A section drawn as a Card: one that can't be pinned, or a pinnable one by its `section`. Its
 * title is h3 under its group's heading unless said (`heading`).
 */
type CardSectionProps = { className?: string; heading?: SectionTitleLevel } & (
  | { card: Promise<AnalyticsCard>; section?: undefined }
  | {
      card: Promise<Pinnable<AnalyticsCard>>;
      /** The section, by the parameter its pin travels in. */
      section: PinnableSection;
    }
);

/**
 * A section of Analytics drawn as a Card (GLOSSARY: Card), once its figures arrive: its own
 * component draws it, each figure opening its Drill-down back to Analytics. With nothing in the
 * Period, a quiet line says so instead. A pinnable one (GLOSSARY: Card Period) has its Period
 * dropdown beside its title, its preset marked there when pinned, and is read over the reading
 * its result names.
 */
export async function CardSection({
  card,
  section,
  className = '',
  heading = 'h3',
}: CardSectionProps) {
  const { reading, isPinned, periodName, ...loaded }: AnalyticsCard & Partial<SectionReading> =
    await card;
  const declaration = declarationOf(loaded);
  const titleAside = section && reading && (
    <SectionCardPeriod
      name={loaded.name}
      section={section}
      reading={reading}
      isPinned={isPinned === true}
    />
  );
  if (loaded.isEmpty) {
    return (
      <SectionCard
        name={loaded.name}
        className={className}
        heading={heading}
        titleAside={titleAside}
        unconverted={{
          count: loaded.unconvertedCount,
          counted: loaded.id === 'account-balances' ? 'Account' : 'Transaction',
        }}
      >
        {declaration.notice?.(loaded)}
        <SectionEmpty>
          {declaration.empty(section ? sectionPeriodInSentence(periodName) : '')}
        </SectionEmpty>
      </SectionCard>
    );
  }
  return declaration.draw({
    card: loaded,
    className: `min-w-0 ${className}`,
    titleAside,
    heading,
  });
}

interface SectionCardPeriodProps extends Pick<SectionReading, 'reading' | 'isPinned'> {
  /** The section's name, which names its dropdown. */
  name: string;
  section: PinnableSection;
}

/**
 * A pinnable section's Card Period beside its title (GLOSSARY: Card Period): its dropdown, and its
 * preset marked when pinned, from the reading its result names. Every pinnable section's header
 * uses it: the Card sections, Net worth and Profit and loss.
 */
export function SectionCardPeriod({ name, section, reading, isPinned }: SectionCardPeriodProps) {
  return (
    // Keyed by the page's URL, so back and forward show the pick that URL holds.
    <CardPeriod
      key={analyticsHref(reading.page)}
      name={name}
      section={section}
      page={reading.page}
      pinned={isPinned && reading.period.kind === 'preset' ? reading.period.preset : null}
      today={reading.to}
    />
  );
}
