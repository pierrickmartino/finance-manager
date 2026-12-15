/**
 * PROTOTYPE, throwaway. Variant D, "Focus": master / detail, like Accounts and Payees. One line
 * of totals under the title, then a list of the Mortgage's parts (Tranches, Pledged 3a, Add,
 * Settings) beside one part in full: its balance, how much of it is repaid, its terms, its
 * figures over the Period and its own form. `?item=` picks the part.
 */

import Link from 'next/link';
import { FigureLink } from '@/app/analytics/card/figure-link';
import {
  BADGE_CLASS,
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  KEY_FIGURE_AMOUNT_CLASS,
  LIST_ITEM_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import { presetLabel } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import {
  RATE_TYPE_LABELS,
  type PledgedSummary,
  type TrancheSummary,
} from '@/server/services/mortgages';
import {
  AddTrancheForm,
  EditTrancheTermsForm,
  PledgeForm,
  RenameMortgageForm,
  UnpledgeButton,
} from '../mortgage-forms';
import { timeLeftLabel } from '../view';
import { drillHref, param, protoHref, ProtoHeader, type PrototypeData } from './prototype-shared';
import { ContractRate, Rate } from './table-cells';

type Item =
  | { kind: 'tranche'; tranche: TrancheSummary }
  | { kind: 'pledged'; account: PledgedSummary }
  | { kind: 'add' }
  | { kind: 'settings' };

function itemOf(data: PrototypeData): Item {
  const [kind, id] = (param(data, 'item') ?? '').split(':');
  const tranche = data.summary.tranches.find((t) => t.id === id);
  const account = data.summary.pledged.find((a) => a.accountId === id);
  if (kind === 'tranche' && tranche) return { kind, tranche };
  if (kind === 'pledged' && account) return { kind, account };
  if (kind === 'settings') return { kind };
  const first = data.summary.tranches.find((t) => !t.isClosed) ?? data.summary.tranches[0];
  return kind !== 'add' && first ? { kind: 'tranche', tranche: first } : { kind: 'add' };
}

const keyOf = (item: Item): string =>
  item.kind === 'tranche'
    ? `tranche:${item.tranche.id}`
    : item.kind === 'pledged'
      ? `pledged:${item.account.accountId}`
      : item.kind;

export function VariantFocus({ data }: { data: PrototypeData }) {
  const { summary, fmt } = data;
  const item = itemOf(data);
  const chf = (minor: number | null) =>
    minor === null ? '—' : fmt.amount(minor, { currency: BASE_CURRENCY });
  return (
    <section className="flex flex-col gap-6">
      <ProtoHeader data={data}>
        <p className="text-sm text-muted tabular-nums">
          <span className="text-ink">{chf(summary.outstandingBalanceMinor)}</span> outstanding ·{' '}
          <span className="text-ink">{chf(summary.netDebtMinor)}</span> net debt ·{' '}
          {summary.tranches.length} Tranches · {summary.pledged.length} Pledged 3a
        </p>
      </ProtoHeader>
      <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <PartsList data={data} selected={keyOf(item)} />
        <div className={`${CARD_CLASS} p-5`}>
          {item.kind === 'tranche' && <TrancheDetail data={data} tranche={item.tranche} />}
          {item.kind === 'pledged' && <PledgedDetail data={data} account={item.account} />}
          {item.kind === 'add' && (
            <div className="flex max-w-2xl flex-col gap-3">
              <h2 className={SECTION_TITLE_CLASS}>Add a Tranche</h2>
              <AddTrancheForm
                mortgageId={summary.id}
                candidates={data.trancheCandidates}
                tranches={summary.tranches}
              />
            </div>
          )}
          {item.kind === 'settings' && (
            <div className="flex max-w-2xl flex-col gap-3">
              <h2 className={SECTION_TITLE_CLASS}>Mortgage settings</h2>
              <h3 className={GROUP_LABEL_CLASS}>Rename</h3>
              <RenameMortgageForm mortgage={{ id: summary.id, name: summary.name }} />
              <h3 className={`${GROUP_LABEL_CLASS} pt-3`}>Pledge a 3a Account</h3>
              <PledgeForm mortgageId={summary.id} candidates={data.pledgeCandidates} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function PartLink({
  data,
  itemKey,
  selected,
  children,
}: {
  data: PrototypeData;
  itemKey: string;
  selected: string;
  children: React.ReactNode;
}) {
  const on = itemKey === selected;
  return (
    <Link
      href={protoHref(data, { item: itemKey })}
      scroll={false}
      aria-current={on ? 'true' : undefined}
      className={`flex flex-col rounded-md px-3 py-2 ${LIST_ITEM_CLASS[on ? 'selected' : 'idle']}`}
    >
      {children}
    </Link>
  );
}

function PartsList({ data, selected }: { data: PrototypeData; selected: string }) {
  const { summary, fmt } = data;
  return (
    <nav aria-label="Mortgage parts" className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <span className={`${GROUP_LABEL_CLASS} px-3 pb-1`}>Tranches</span>
        {summary.tranches.map((tranche) => (
          <PartLink
            key={tranche.id}
            data={data}
            itemKey={`tranche:${tranche.id}`}
            selected={selected}
          >
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className={`truncate font-medium ${tranche.isClosed ? 'text-muted' : ''}`}>
                {tranche.name}
              </span>
              <span className="whitespace-nowrap tabular-nums">
                {fmt.amount(tranche.balanceMinor, { currency: tranche.currency })}
              </span>
            </span>
            <span className="text-xs text-muted">
              <ContractRate tranche={tranche} fmt={fmt} /> · {timeLeftLabel(tranche, summary.date)}
            </span>
          </PartLink>
        ))}
        {summary.notInTranche.map((rest) => (
          <div key={rest.accountId} className="px-3 py-2 text-xs text-warning">
            Not in any Tranche: {fmt.amount(rest.balanceMinor, { currency: rest.currency })} (
            {rest.accountName})
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-0.5">
        <span className={`${GROUP_LABEL_CLASS} px-3 pb-1`}>Pledged 3a</span>
        {summary.pledged.length === 0 && (
          <span className="px-3 text-xs text-muted">None pledged.</span>
        )}
        {summary.pledged.map((account) => (
          <PartLink
            key={account.accountId}
            data={data}
            itemKey={`pledged:${account.accountId}`}
            selected={selected}
          >
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">{account.accountName}</span>
              <span className="whitespace-nowrap tabular-nums">
                {fmt.amount(account.balanceMinor, { currency: account.currency })}
              </span>
            </span>
            <span className="text-xs text-muted">{account.bankName}</span>
          </PartLink>
        ))}
      </div>
      <div className="flex flex-col gap-0.5 border-t border-rule pt-3">
        <PartLink data={data} itemKey="add" selected={selected}>
          <span className="text-sm">Add a Tranche</span>
        </PartLink>
        <PartLink data={data} itemKey="settings" selected={selected}>
          <span className="text-sm">Mortgage settings</span>
        </PartLink>
      </div>
    </nav>
  );
}

function Term({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className={GROUP_LABEL_CLASS}>{label}</dt>
      <dd className="text-sm tabular-nums">{children}</dd>
    </div>
  );
}

function TrancheDetail({ data, tranche }: { data: PrototypeData; tranche: TrancheSummary }) {
  const { fmt, summary, period } = data;
  const over = period.tranches.find((t) => t.id === tranche.id);
  // A loan's balance is negative: what is owed is its absolute value.
  const repaid = Math.max(tranche.amountBorrowedMinor - Math.abs(tranche.balanceMinor), 0);
  const share = tranche.amountBorrowedMinor > 0 ? repaid / tranche.amountBorrowedMinor : 0;
  const money = (minor: number) => fmt.amount(minor, { currency: tranche.currency });
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className={`${SECTION_TITLE_CLASS} flex items-center gap-2`}>
            {tranche.name}
            {tranche.isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
          </h2>
          <span className="text-sm text-muted">
            {tranche.bankName} · {tranche.accountName}
          </span>
        </div>
        <span className={HEADLINE_AMOUNT_CLASS}>
          <FigureLink href={accountHref(tranche.accountId)}>
            {money(tranche.balanceMinor)}
          </FigureLink>
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="h-2 overflow-hidden rounded-sm bg-sunken" aria-hidden>
          <div className="h-full bg-ink-soft" style={{ width: `${(share * 100).toFixed(1)}%` }} />
        </div>
        <span className="text-xs text-muted tabular-nums">
          {money(repaid)} of {money(tranche.amountBorrowedMinor)} repaid ({fmt.percent(share)})
          since {fmt.date(tranche.startDate)}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-4 border-y border-rule py-4 sm:grid-cols-4">
        <Term label="Rate type">{RATE_TYPE_LABELS[tranche.rateType]}</Term>
        <Term label="Rate">
          <ContractRate tranche={tranche} fmt={fmt} />
        </Term>
        <Term label="Maturity date">
          {tranche.maturityDate ? (
            fmt.date(tranche.maturityDate)
          ) : (
            <span className="text-muted">—</span>
          )}
        </Term>
        <Term label="Time left">{timeLeftLabel(tranche, summary.date)}</Term>
      </dl>
      {over && (
        <section className="flex flex-col gap-3">
          <h3 className={GROUP_LABEL_CLASS}>
            {presetLabel(period.preset, period.to)} · {fmt.date(period.from)} –{' '}
            {fmt.date(period.to)}
          </h3>
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted">Mortgage interest</span>
              <span className={KEY_FIGURE_AMOUNT_CLASS}>
                <FigureLink
                  href={drillHref(data, { figure: 'mortgageInterest', trancheId: tranche.id })}
                >
                  {money(over.mortgageInterest.amountMinor)}
                </FigureLink>
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted">Principal repayments</span>
              <span className={KEY_FIGURE_AMOUNT_CLASS}>
                <FigureLink
                  href={drillHref(data, { figure: 'principalRepayments', trancheId: tranche.id })}
                >
                  {money(over.principalRepayments.amountMinor)}
                </FigureLink>
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted">Effective rate</span>
              <span className={KEY_FIGURE_AMOUNT_CLASS}>
                <Rate basisPoints={over.effectiveRateBasisPoints} fmt={fmt} />
              </span>
            </div>
          </div>
        </section>
      )}
      <details className="border-t border-rule pt-4">
        <summary className="cursor-pointer text-sm font-medium">Edit terms</summary>
        <div className="mt-3 max-w-2xl">
          <EditTrancheTermsForm mortgageId={summary.id} tranche={tranche} />
        </div>
      </details>
    </div>
  );
}

function PledgedDetail({ data, account }: { data: PrototypeData; account: PledgedSummary }) {
  const { fmt, summary, period } = data;
  const over = period.pledged.find((a) => a.accountId === account.accountId);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className={SECTION_TITLE_CLASS}>{account.accountName}</h2>
          <span className="text-sm text-muted">{account.bankName} · Pledged 3a</span>
        </div>
        <span className={HEADLINE_AMOUNT_CLASS}>
          <FigureLink href={accountHref(account.accountId)}>
            {fmt.amount(account.balanceMinor, { currency: account.currency })}
          </FigureLink>
        </span>
      </div>
      {over && (
        <div className="flex flex-col gap-1 border-y border-rule py-4">
          <span className="text-xs text-muted">
            Indirect amortisation, {presetLabel(period.preset, period.to).toLowerCase()}
          </span>
          <span className={KEY_FIGURE_AMOUNT_CLASS}>
            <FigureLink
              href={drillHref(data, {
                figure: 'indirectAmortisation',
                pledgedId: account.accountId,
              })}
            >
              {fmt.amount(over.indirectAmortisation.amountMinor, { currency: account.currency })}
            </FigureLink>
          </span>
        </div>
      )}
      <div>
        <UnpledgeButton mortgageId={summary.id} account={account} />
      </div>
    </div>
  );
}
