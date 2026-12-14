import type { Metadata } from 'next';
import Link from 'next/link';
import { CARD_CLASS, PAGE_TITLE_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { getServiceContext } from '@/server/app-context';
import { listMortgages } from '@/server/services/mortgages';
import { CreateMortgageForm } from './mortgage-forms';
import { mortgagePath } from './view';

export const metadata: Metadata = { title: 'Mortgages · Finance Manager' };

/** The Mortgages: each one links to its Mortgage page; a new one is named here. */
export default async function MortgagesPage() {
  const ctx = await getServiceContext();
  const mortgages = await listMortgages(ctx);

  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className={PAGE_TITLE_CLASS}>Mortgages</h1>
        <p className="text-sm text-muted">
          Each Mortgage groups its Tranches, held in one or more loan Accounts.
        </p>
      </header>
      {mortgages.length === 0 ? (
        <p className="text-sm text-muted">No Mortgage yet. Name one below to start.</p>
      ) : (
        <ul aria-label="Mortgages" className={`${CARD_CLASS} divide-y divide-rule`}>
          {mortgages.map((mortgage) => (
            <li key={mortgage.id}>
              <Link
                href={mortgagePath(mortgage.id)}
                className="block px-4 py-3 font-medium hover:bg-sunken"
              >
                {mortgage.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="new-mortgage" className="flex flex-col gap-2">
        <h2 id="new-mortgage" className={SECTION_TITLE_CLASS}>
          New Mortgage
        </h2>
        <CreateMortgageForm />
      </section>
    </section>
  );
}
