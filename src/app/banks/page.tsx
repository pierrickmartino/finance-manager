import type { Metadata } from 'next';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { listAccountBalances } from '@/server/services/accounts/balances';
import { listBanks } from '@/server/services/banks';
import { BankDetail } from './bank-detail';
import { BankList } from './bank-list';
import { CreateBankForm } from './create-bank-form';
import { selectBank, summarizeBanks } from './view';
import { BanksPrototype } from './prototype';
import { readPrototype } from './prototype/data';
import { BANKS_VARIANTS, banksVariantOf } from './prototype/variants';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';

export const metadata: Metadata = { title: 'Banks · Finance Manager' };

interface BanksPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

/**
 * Banks as master / detail, like the Accounts page: the Banks with their CHF totals on the
 * left, the selected one (`?bank=`, else the first) on the right with its Accounts. Balances are
 * today's. A Bank is added from the Add button, in the Add drawer (`?add=bank`, ADR-0046); with
 * no Bank yet, the page says so beside it.
 */
export default async function BanksPage({ searchParams }: BanksPageProps) {
  const ctx = await getServiceContext();
  const params = await searchParams;
  const [banks, balances, fmt] = await Promise.all([
    listBanks(ctx),
    listAccountBalances(ctx),
    getFormatter(),
  ]);
  const summaries = summarizeBanks(banks, balances);
  const selected = selectBank(summaries, param(params.bank));
  // PROTOTYPE
  const variant = banksVariantOf(params.variant);
  const prototype = variant && selected ? await readPrototype(ctx, summaries) : null;

  return (
    <section className="flex flex-col gap-6">
      <TitleRow aside={<AddButton choices={[{ kind: 'bank', item: 'Bank' }]} />}>
        <h1 className={PAGE_TITLE_CLASS}>Banks</h1>
      </TitleRow>
      {variant && prototype ? (
        <BanksPrototype key={variant} variant={variant} {...prototype} />
      ) : selected ? (
        <div className="grid items-start gap-6 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)]">
          <BankList summaries={summaries} selected={selected.bank.id} fmt={fmt} />
          <BankDetail key={selected.bank.id} summary={selected} fmt={fmt} />
        </div>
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
      {process.env.NODE_ENV !== 'production' && <PrototypeSwitcher variants={BANKS_VARIANTS} />}
    </section>
  );
}
