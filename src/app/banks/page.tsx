import type { Metadata } from 'next';
import { getServiceContext } from '@/server/app-context';
import { listAccountBalances } from '@/server/services/accounts/balances';
import { listBanks } from '@/server/services/banks';
import { BankSkyline } from './bank-skyline';
import { CreateBankForm } from './create-bank-form';
import { summarizeBanks } from './view';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';

export const metadata: Metadata = { title: 'Banks · Finance Manager' };

/**
 * Banks as a skyline (ADR-0054): what each holds in CHF, by Account, with the open one (`?bank=`)
 * widened into its detail. Balances are today's. A Bank is added from the Add button, in the Add
 * drawer (`?add=bank`, ADR-0046); with no Bank yet, the page says so beside it.
 */
export default async function BanksPage() {
  const ctx = await getServiceContext();
  const [banks, balances] = await Promise.all([listBanks(ctx), listAccountBalances(ctx)]);
  const summaries = summarizeBanks(banks, balances);

  return (
    <section className="flex flex-col gap-6">
      <TitleRow aside={<AddButton choices={[{ kind: 'bank', item: 'Bank' }]} />}>
        <h1 className={PAGE_TITLE_CLASS}>Banks</h1>
      </TitleRow>
      {summaries.length > 0 ? (
        <BankSkyline summaries={summaries} />
      ) : (
        <p className="text-sm text-muted">
          No Banks yet. A Bank holds your Accounts: add it first.
        </p>
      )}
      <AddDrawer
        kind="bank"
        title="Add Bank"
        description="The institution holding one or more Accounts. Add its Accounts once it exists."
      >
        <CreateBankForm />
      </AddDrawer>
    </section>
  );
}
