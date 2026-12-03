import { analyticsHref, presetNameInSentence, type PinnableSection } from '@/lib/analytics/period';
import type { AnalyticsCard } from '@/lib/analytics/cards';
import type { LegacyCard, Pinnable, SectionReading } from '@/server/services/analytics';
import { AccountBalancesCard } from './card/account-balances-card';
import { ChartCard } from './card/chart-card';
import { IncomeAndExpensePerIntervalCard } from './card/income-and-expense-per-interval-card';
import { IncomeVsExpenseCard } from './card/income-vs-expense-card';
import { NetCashFlowCard } from './card/net-cash-flow-card';
import { ProfitPerIntervalCard } from './card/profit-per-interval-card';
import { SpendingByCategoryCard } from './card/spending-by-category-card';
import { CardPeriod } from './card-period';
import { SectionCard, SectionEmpty } from './section';

/** The Card sections drawn without a lead: no sentence or figure under their title. */
const WITHOUT_LEAD: readonly PinnableSection[] = [
  'income-vs-expense',
  'spending-by-category',
  'income-and-expense-per-interval',
  'profit-per-interval',
];

/** A Card as its section receives it: a Card of its own, or one the generic card still reads. */
type SectionedCard = AnalyticsCard | LegacyCard;

const isLegacy = (card: SectionedCard): card is LegacyCard => 'visualisation' in card;

interface CardSectionBase {
  /**
   * What is missing when nothing the section reports falls in its Period ("no expense"): the quiet
   * line says it of "these intervals", or of a pinned Card's own Period by name.
   */
  empty: string;
  className?: string;
}

/** A section drawn as a Card: one that can't be pinned, or a pinnable one by its `section`. */
type CardSectionProps = CardSectionBase &
  (
    | { card: Promise<SectionedCard>; section?: undefined }
    | {
        card: Promise<Pinnable<SectionedCard>>;
        /** The section, by the parameter its pin travels in. */
        section: PinnableSection;
      }
  );

/**
 * A section of Analytics drawn as a Card on Analytics (GLOSSARY: Card), once
 * its figures arrive: the same headline, chart and facts, each opening its Drill-down back to
 * Analytics. With nothing in the Period, a quiet line says so instead. A pinnable one (GLOSSARY:
 * Card Period) has its Period dropdown beside its title, its preset marked there when pinned, and
 * is read over the reading its result names.
 */
export async function CardSection({ card, section, empty, className = '' }: CardSectionProps) {
  const { reading, isPinned, periodName, ...loaded }: SectionedCard & Partial<SectionReading> =
    await card;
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
        titleAside={titleAside}
        unconverted={{
          count: loaded.unconvertedCount,
          counted:
            isLegacy(loaded) && loaded.source === 'account_balances' ? 'Account' : 'Transaction',
        }}
      >
        <SectionEmpty>
          Nothing to show yet: {empty}
          {section && ` ${periodName ? presetNameInSentence(periodName) : 'in this Period'}`}.
        </SectionEmpty>
      </SectionCard>
    );
  }
  if (!isLegacy(loaded)) {
    return (
      <AnalyticsCardBody card={loaded} className={`min-w-0 ${className}`} titleAside={titleAside} />
    );
  }
  return (
    <ChartCard
      card={loaded}
      className={`min-w-0 ${className}`}
      titleAside={titleAside}
      // Income vs. expense reads from its chart alone: no facts, only its legend under the Period.
      isCompact={section === 'income-vs-expense'}
      // Spending by Category's ring: half the Card, its Categories by name and share alone.
      isRingLarge={section === 'spending-by-category'}
      hasLead={!section || !WITHOUT_LEAD.includes(section)}
    />
  );
}

/** A Card of its own, drawn by its own component. */
function AnalyticsCardBody({
  card,
  className,
  titleAside,
}: {
  card: AnalyticsCard;
  className: string;
  titleAside: React.ReactNode;
}) {
  switch (card.id) {
    case 'income-vs-expense':
      return <IncomeVsExpenseCard card={card} className={className} titleAside={titleAside} />;
    case 'income-and-expense-per-interval':
      return (
        <IncomeAndExpensePerIntervalCard
          card={card}
          className={className}
          titleAside={titleAside}
        />
      );
    case 'spending-by-category':
      return <SpendingByCategoryCard card={card} className={className} titleAside={titleAside} />;
    case 'net-cash-flow':
      return <NetCashFlowCard card={card} className={className} titleAside={titleAside} />;
    case 'profit-per-interval':
      return <ProfitPerIntervalCard card={card} className={className} titleAside={titleAside} />;
    case 'account-balances':
      return <AccountBalancesCard card={card} className={className} />;
  }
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
