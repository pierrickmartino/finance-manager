/**
 * PROTOTYPE, throwaway. Variant B, "Statement": the Mortgage read as a ledger, like Analytics'
 * Profit and loss. Today's position adds up line by line (Tranches, Outstanding balance, less the
 * Pledged 3a, Net debt); the Period beside it as a second statement. Every form moves to a
 * Manage tab, so the Overview is figures only.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import {
  BADGE_CLASS,
  GROUP_LABEL_CLASS,
  SECTION_TITLE_CLASS,
  STATEMENT_HEADLINE_CLASS,
  TAB_CLASS,
  TAB_LIST_CLASS,
} from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import { presetLabel } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import {
  AddTrancheForm,
  EditTrancheTermsForm,
  PledgeForm,
  RenameMortgageForm,
  UnpledgeButton,
} from '../mortgage-forms';
import { timeLeftLabel } from '../view';
import {
  drillHref,
  param,
  protoHref,
  ProtoHeader,
  sumChf,
  type PrototypeData,
} from './prototype-shared';
import { ContractRate, Rate } from './table-cells';

const LINE = 'flex items-baseline justify-between gap-4 py-2';
const AMOUNT = 'shrink-0 text-right tabular-nums';

export function VariantStatement({ data }: { data: PrototypeData }) {
  const tab = param(data, 'tab') === 'manage' ? 'manage' : 'overview';
  return (
    <section className="flex flex-col gap-6">
      <ProtoHeader data={data} />
      <nav aria-label="Mortgage" className={TAB_LIST_CLASS}>
        {(['overview', 'manage'] as const).map((key) => (
          <Link
            key={key}
            href={protoHref(data, { tab: key })}
            aria-current={tab === key ? 'page' : undefined}
            className={TAB_CLASS[tab === key ? 'on' : 'off']}
          >
            {key === 'overview' ? 'Overview' : 'Manage'}
          </Link>
        ))}
      </nav>
      {tab === 'overview' ? <Overview data={data} /> : <Manage data={data} />}
    </section>
  );
}

function Overview({ data }: { data: PrototypeData }) {
  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Position data={data} />
      <OverPeriod data={data} />
    </div>
  );
}

function StatementHead({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-rule-strong pb-2">
      <h2 className={SECTION_TITLE_CLASS}>{title}</h2>
      <span className="text-sm text-muted tabular-nums">{note}</span>
    </div>
  );
}

function Chf({ minor, data, href }: { minor: number | null; data: PrototypeData; href?: string }) {
  if (minor === null) return <span className="text-muted">—</span>;
  const text = data.fmt.amount(minor, { currency: BASE_CURRENCY });
  return href ? <FigureLink href={href}>{text}</FigureLink> : <>{text}</>;
}

function TotalLine({
  label,
  children,
  strong,
}: {
  label: string;
  children: ReactNode;
  strong?: boolean;
}) {
  return (
    <div className={`${LINE} border-t ${strong ? 'border-ink-soft' : 'border-rule-strong'}`}>
      <span className={strong ? 'text-sm font-semibold' : 'text-sm font-medium'}>{label}</span>
      <span className={`${AMOUNT} ${strong ? 'font-semibold' : 'font-medium'}`}>{children}</span>
    </div>
  );
}

/** Today's position, adding up to the Net debt. */
function Position({ data }: { data: PrototypeData }) {
  const { summary, fmt } = data;
  return (
    <section aria-labelledby="position" className="flex flex-col">
      <div className="flex flex-col gap-1 pb-4">
        <span id="position" className="text-sm text-ink-soft">
          Net debt today
        </span>
        <span className={STATEMENT_HEADLINE_CLASS}>
          <Chf minor={summary.netDebtMinor} data={data} />
        </span>
      </div>
      <StatementHead title="Position" note={fmt.date(summary.date)} />
      <ul className="divide-y divide-rule">
        {summary.tranches.map((tranche) => (
          <li key={tranche.id} className={`${LINE} ${tranche.isClosed ? 'text-muted' : ''}`}>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <Link href={accountHref(tranche.accountId)} className="font-medium hover:underline">
                  {tranche.name}
                </Link>
                {tranche.isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
              </span>
              <span className="block text-xs text-muted">
                {tranche.bankName} · {tranche.rateType === 'fixed' ? 'Fixed ' : ''}
                <ContractRate tranche={tranche} fmt={fmt} /> ·{' '}
                {tranche.maturityDate ? `matures ${fmt.date(tranche.maturityDate)}, ` : ''}
                {timeLeftLabel(tranche, summary.date)}
              </span>
            </span>
            <span className={AMOUNT}>
              <FigureLink href={accountHref(tranche.accountId)}>
                {fmt.amount(tranche.balanceMinor, { currency: tranche.currency })}
              </FigureLink>
            </span>
          </li>
        ))}
        {summary.notInTranche.map((rest) => (
          <li key={rest.accountId} className={LINE}>
            <span className="min-w-0">
              <span className="font-medium">Not in any Tranche</span>
              <span className="block text-xs text-warning">
                {rest.accountName} · name the Tranche each repayment is for
              </span>
            </span>
            <span className={AMOUNT}>
              {fmt.amount(rest.balanceMinor, { currency: rest.currency })}
            </span>
          </li>
        ))}
      </ul>
      <TotalLine label="Outstanding balance">
        <Chf minor={summary.outstandingBalanceMinor} data={data} />
      </TotalLine>
      <ul className="divide-y divide-rule">
        {summary.pledged.map((account) => (
          <li key={account.accountId} className={LINE}>
            <span className="min-w-0 text-sm">
              <span className="text-muted">Pledged </span>
              <Link href={accountHref(account.accountId)} className="font-medium hover:underline">
                {account.accountName}
              </Link>
              <span className="block text-xs text-muted">{account.bankName}</span>
            </span>
            <span className={AMOUNT}>
              {fmt.amount(account.balanceMinor, { currency: account.currency })}
            </span>
          </li>
        ))}
        {summary.pledged.length === 0 && (
          <li className={`${LINE} text-sm text-muted`}>No 3a pledged.</li>
        )}
      </ul>
      <TotalLine label="Net debt" strong>
        <Chf minor={summary.netDebtMinor} data={data} />
      </TotalLine>
    </section>
  );
}

/** The Period as a second statement: the cost, then the Debt reduction. */
function OverPeriod({ data }: { data: PrototypeData }) {
  const { period, fmt } = data;
  const reduction = sumChf([
    period.principalRepayments.chfAmountMinor,
    period.indirectAmortisation.chfAmountMinor,
  ]);
  return (
    <section aria-labelledby="over-period" className="flex flex-col">
      <div className="flex flex-col gap-1 pb-4">
        <span id="over-period" className="text-sm text-ink-soft">
          Debt reduction, {presetLabel(period.preset, period.to).toLowerCase()}
        </span>
        <span className={STATEMENT_HEADLINE_CLASS}>
          <Chf minor={reduction} data={data} />
        </span>
      </div>
      <StatementHead
        title="Over the Period"
        note={`${fmt.date(period.from)} – ${fmt.date(period.to)}`}
      />
      <div className={LINE}>
        <span className="text-sm">Mortgage interest</span>
        <span className={AMOUNT}>
          <Chf
            minor={period.mortgageInterest.chfAmountMinor}
            data={data}
            href={drillHref(data, { figure: 'mortgageInterest' })}
          />
        </span>
      </div>
      <div className={`${LINE} border-t border-rule`}>
        <span className="text-sm text-muted">Effective rate</span>
        <span className={`${AMOUNT} text-muted`}>
          <Rate basisPoints={period.effectiveRateBasisPoints} fmt={fmt} />
        </span>
      </div>
      <h3 className={`${GROUP_LABEL_CLASS} pt-5 pb-1`}>Debt reduction</h3>
      <div className={`${LINE} border-t border-rule`}>
        <span className="text-sm">Principal repayments</span>
        <span className={AMOUNT}>
          <Chf
            minor={period.principalRepayments.chfAmountMinor}
            data={data}
            href={drillHref(data, { figure: 'principalRepayments' })}
          />
        </span>
      </div>
      {period.tranches.map((tranche) => (
        <div key={tranche.id} className={`${LINE} py-1 pl-4 text-xs text-muted`}>
          <span>{tranche.name}</span>
          <FigureLink
            href={drillHref(data, { figure: 'principalRepayments', trancheId: tranche.id })}
          >
            {fmt.amount(tranche.principalRepayments.amountMinor, { currency: tranche.currency })}
          </FigureLink>
        </div>
      ))}
      <div className={`${LINE} border-t border-rule`}>
        <span className="text-sm">Indirect amortisation</span>
        <span className={AMOUNT}>
          <Chf
            minor={period.indirectAmortisation.chfAmountMinor}
            data={data}
            href={drillHref(data, { figure: 'indirectAmortisation' })}
          />
        </span>
      </div>
      {period.pledged.map((account) => (
        <div key={account.accountId} className={`${LINE} py-1 pl-4 text-xs text-muted`}>
          <span>{account.accountName}</span>
          <FigureLink
            href={drillHref(data, { figure: 'indirectAmortisation', pledgedId: account.accountId })}
          >
            {fmt.amount(account.indirectAmortisation.amountMinor, { currency: account.currency })}
          </FigureLink>
        </div>
      ))}
      <TotalLine label="Debt reduction" strong>
        <Chf minor={reduction} data={data} />
      </TotalLine>
    </section>
  );
}

/** Every form, away from the figures. */
function Manage({ data }: { data: PrototypeData }) {
  const { summary } = data;
  return (
    <div className="grid max-w-5xl gap-10 lg:grid-cols-2">
      <section className="flex flex-col gap-3">
        <h2 className={SECTION_TITLE_CLASS}>Tranche terms</h2>
        {summary.tranches.length === 0 && <p className="text-sm text-muted">No Tranche yet.</p>}
        {summary.tranches.map((tranche) => (
          <details key={tranche.id} className="border-b border-rule pb-2">
            <summary className="cursor-pointer py-1 text-sm font-medium">{tranche.name}</summary>
            <div className="mt-3">
              <EditTrancheTermsForm mortgageId={summary.id} tranche={tranche} />
            </div>
          </details>
        ))}
        <h2 className={`${SECTION_TITLE_CLASS} pt-4`}>Add a Tranche</h2>
        <AddTrancheForm
          mortgageId={summary.id}
          candidates={data.trancheCandidates}
          tranches={summary.tranches}
        />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className={SECTION_TITLE_CLASS}>Pledged 3a</h2>
        <ul className="divide-y divide-rule">
          {summary.pledged.map((account) => (
            <li key={account.accountId} className={LINE}>
              <span className="text-sm font-medium">{account.accountName}</span>
              <UnpledgeButton mortgageId={summary.id} account={account} />
            </li>
          ))}
        </ul>
        <PledgeForm mortgageId={summary.id} candidates={data.pledgeCandidates} />
        <h2 className={`${SECTION_TITLE_CLASS} pt-4`}>Rename</h2>
        <RenameMortgageForm mortgage={{ id: summary.id, name: summary.name }} />
      </section>
    </div>
  );
}
