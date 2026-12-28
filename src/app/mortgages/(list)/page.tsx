import { OpeningPageLink } from '@/components/opening-page-link';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { listMortgagesOverview, readRateStress } from '@/server/services/mortgages';
import { CrossSection } from '../cross-section/cross-section';
import { sectionsOf, totalFigures } from '../cross-section/sections';
import { RateStress } from '../rate-stress/rate-stress';
import { CreateMortgageForm } from '../mortgage-forms';
import { CreateRealEstateForm } from '../real-estate/real-estate-forms';
import { NavTransition } from '@/components/nav-transition';

export const metadata: Metadata = { title: 'Mortgages · Finance Manager' };

/**
 * The household's Real Estate and Mortgages together (GLOSSARY: Mortgages page): each Real
 * Estate drawn to scale with the debt secured on it, under their figures (ADR-0054), then the Rate stress test. Either is
 * added from the Add button's menu, in its Add drawer (`?add=mortgage`, `?add=real-estate`, ADR-0046).
 */
export default async function MortgagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await getServiceContext();
  const [overview, fmt] = await Promise.all([
    listMortgagesOverview(ctx, { date: swissToday() }),
    getFormatter(),
  ]);
  const stress = await readRateStress(ctx, overview);
  const sections = sectionsOf(overview);

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <PageHeader
          title="Mortgages"
          back={<OpeningPageLink params={params} />}
          context={<p>On {fmt.date(overview.date)}</p>}
          primary={
            <AddButton
              choices={[
                { kind: 'mortgage', item: 'Mortgage' },
                { kind: 'real-estate', item: 'Real Estate' },
              ]}
            />
          }
        />

        <section id="real-estate" aria-label="Real Estate" className="scroll-mt-4">
          {sections.length === 0 ? (
            <p className="text-sm text-muted">
              No Real Estate yet. Add the Real Estate a Mortgage is secured on.
            </p>
          ) : (
            <CrossSection
              sections={sections}
              totals={totalFigures(overview)}
              date={overview.date}
            />
          )}
        </section>
        <RateStress stress={stress} />
        <p className="text-xs text-muted">
          Each Mortgage is secured on one Real Estate and groups its Tranches.
        </p>

        <AddDrawer
          kind="mortgage"
          title="Add Mortgage"
          description="A debt secured on one Real Estate, made up of Tranches. Add its Tranches from its page once it exists."
        >
          <CreateMortgageForm realEstate={overview.realEstate} />
        </AddDrawer>
        <AddDrawer
          kind="real-estate"
          title="Add Real Estate"
          description="A property the household owns. Record its Valuations from its page once it exists."
        >
          <CreateRealEstateForm />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}
