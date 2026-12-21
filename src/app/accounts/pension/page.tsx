import type { Metadata } from 'next';
import Link from 'next/link';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { getPensionSummary } from '@/server/services/pension';
import { CreateHolderForm } from './holder-forms';
import { HolderSection, NoHolderSection } from './pension-group';

export const metadata: Metadata = { title: 'Pension · Finance Manager' };

/**
 * The Pension page (GLOSSARY, ADR-0047): each Holder's 3a Accounts with their balance today and a
 * total per Holder, then the 3a Accounts naming none. Holders are renamed and deleted here, and
 * added from the Add button, in the Add drawer (`?add=holder`, ADR-0046).
 */
export default async function PensionPage() {
  const ctx = await getServiceContext();
  const [summary, fmt] = await Promise.all([
    getPensionSummary(ctx, { date: swissToday() }),
    getFormatter(),
  ]);

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <Link
            transitionTypes={NAV_BACK}
            href="/accounts"
            className="self-start text-sm text-muted hover:underline"
          >
            ← Accounts
          </Link>
          <TitleRow aside={<AddButton choices={[{ kind: 'holder', item: 'Holder' }]} />}>
            <h1 className={PAGE_TITLE_CLASS}>Pension</h1>
          </TitleRow>
          <p className="text-sm text-muted">
            Each Holder&apos;s 3a Accounts, on {fmt.date(summary.date)}.
          </p>
        </header>

        {summary.holders.length === 0 && (
          <p className="text-sm text-muted">
            No Holders yet. A Holder is the person a 3a Account belongs to: add one to see what is
            whose.
          </p>
        )}
        <div className="flex max-w-3xl flex-col gap-4">
          {summary.holders.map((holder) => (
            <HolderSection key={holder.id} holder={holder} fmt={fmt} />
          ))}
          {summary.withoutHolder && <NoHolderSection group={summary.withoutHolder} fmt={fmt} />}
        </div>

        <AddDrawer
          kind="holder"
          title="Add Holder"
          description="The person a 3a Account belongs to, by name. A label only: it gives no access."
        >
          <CreateHolderForm />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}
