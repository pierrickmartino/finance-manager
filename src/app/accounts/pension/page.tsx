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
import { getNetWorthIncludingPension } from '@/server/services/reporting/net-worth-including-pension';
import { CreateHolderForm } from './holder-forms';
import { CreateLifePolicyForm } from './life-policy-forms';
import { NetWorthFigure } from './net-worth-figure';
import { CreatePensionAssetForm } from './pension-asset-forms';
import { HolderSection, NoHolderSection } from './pension-group';

export const metadata: Metadata = { title: 'Pension · Finance Manager' };

/**
 * The Pension page (GLOSSARY, ADR-0047): each Holder's 3a Accounts with their balance today and
 * Pension assets and Life policies with their latest value and its date, and a total per Holder,
 * then the 3a Accounts naming none. Above them, Net worth including pension, once a Pension
 * asset is worth something. Holders are renamed and deleted here; Holders, Pension assets
 * and Life policies are added from the Add button's menu, each in its Add drawer (`?add=holder`,
 * `?add=pension-asset`, `?add=life-policy`, ADR-0046).
 */
export default async function PensionPage() {
  const ctx = await getServiceContext();
  const today = swissToday();
  const [summary, includingPension, fmt] = await Promise.all([
    getPensionSummary(ctx, { date: today }),
    getNetWorthIncludingPension(ctx, { date: today }),
    getFormatter(),
  ]);
  const holders = summary.holders.map(({ id, name }) => ({ id, name }));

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
          <TitleRow
            aside={
              <AddButton
                choices={[
                  { kind: 'pension-asset', item: 'Pension asset' },
                  { kind: 'life-policy', item: 'Life policy' },
                  { kind: 'holder', item: 'Holder' },
                ]}
              />
            }
          >
            <h1 className={PAGE_TITLE_CLASS}>Pension</h1>
          </TitleRow>
          <p className="text-sm text-muted">
            Each Holder&apos;s 3a Accounts, Pension assets and Life policies, on{' '}
            {fmt.date(summary.date)}. Pension assets are valued before tax and do not count in Net
            worth. Life policies are valued at their surrender value and do not count in Net worth
            yet.
          </p>
        </header>

        {includingPension && <NetWorthFigure figure={includingPension} fmt={fmt} />}

        {summary.holders.length === 0 && (
          <p className="text-sm text-muted">
            No Holders yet. A Holder is the person a 3a Account, a Pension asset or a Life policy
            belongs to: add one to see what is whose.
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
          description="The person a 3a Account, a Pension asset or a Life policy belongs to, by name. A label only: it gives no access."
        >
          <CreateHolderForm />
        </AddDrawer>
        <AddDrawer
          kind="pension-asset"
          title="Add Pension asset"
          description="A pension fund or vested benefits balance of one Holder. Its values are added on its own page."
        >
          <CreatePensionAssetForm holders={holders} />
        </AddDrawer>
        <AddDrawer
          kind="life-policy"
          title="Add Life policy"
          description="A life insurance contract of one Holder. Its surrender values are added on its own page."
        >
          <CreateLifePolicyForm holders={holders} />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}
